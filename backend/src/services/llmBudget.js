const { AsyncLocalStorage } = require('node:async_hooks');
const { client } = require('../db');

const runUsage = new AsyncLocalStorage();
const estimate = (value) => Math.ceil((typeof value === 'string' ? value : JSON.stringify(value ?? '')).length / 4);
const isQuotaError = (error) => Number(error?.status ?? error?.statusCode) === 429 ||
  /\b429\b|quota|RESOURCE_EXHAUSTED/i.test(error?.code + ' ' + error?.message);
const quotaError = () => Object.assign(new Error('The daily AI request budget or provider quota is exhausted.'), {
  code: 'RESEARCH_QUOTA_EXCEEDED', statusCode: 429,
});

function integerSetting(value, fallback) {
  const parsed = Number(value);
  return value != null && value !== '' && Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function createBudget({ sql = client, limit = integerSetting(process.env.DAILY_REQUEST_LIMIT, 20),
  reserve = integerSetting(process.env.RESERVE, 2), today = () => new Date().toISOString().slice(0, 10) } = {}) {
  const usable = Math.max(0, limit - reserve);
  const totals = async (connection, day) => {
    const [row] = await connection`
      SELECT COALESCE(sum(requests), 0)::int AS used,
             COALESCE(sum(input_tokens + output_tokens), 0) AS tokens,
             COALESCE(bool_or(quota_exhausted), false) AS exhausted
      FROM llm_usage WHERE day = ${day}::date
    `;
    return { used: row.used, limit, remaining: row.exhausted ? 0 : Math.max(0, usable - row.used), tokensToday: Number(row.tokens) };
  };
  return {
    usage: () => totals(sql, today()),
    async run(fn, { provider, input }) {
      const day = today();
      const allowed = await sql.begin(async (tx) => {
        await tx`SELECT pg_advisory_xact_lock(738242, (${day}::date - DATE '2000-01-01'))`;
        if (!(await totals(tx, day)).remaining) return false;
        await tx`
          INSERT INTO llm_usage (day, provider, requests)
          VALUES (${day}::date, ${provider}, 1)
          ON CONFLICT (day, provider) DO UPDATE SET requests = llm_usage.requests + 1
        `;
        return true;
      });
      if (!allowed) return { blocked: true, remaining: 0 };
      let result;
      let exhausted = false;
      const metrics = runUsage.getStore();
      if (metrics) metrics.requests_used++;
      try {
        result = await fn();
        return result;
      } catch (error) {
        exhausted = isQuotaError(error);
        if (exhausted) throw quotaError();
        throw error;
      } finally {
        const usage = result?.usageMetadata ?? result?.usage;
        const inputTokens = usage?.promptTokenCount ?? usage?.input_tokens ?? estimate(input);
        const outputTokens = usage?.candidatesTokenCount != null
          ? usage.candidatesTokenCount + (usage.thoughtsTokenCount || 0)
          : usage?.output_tokens ?? (result == null ? 0 : estimate(result.text ?? result.output ?? result));
        if (metrics) {
          metrics.input_tokens += inputTokens;
          metrics.output_tokens += outputTokens;
        }
        await sql`
          UPDATE llm_usage SET input_tokens = input_tokens + ${inputTokens},
            output_tokens = output_tokens + ${outputTokens},
            quota_exhausted = quota_exhausted OR ${exhausted}
          WHERE day = ${day}::date AND provider = ${provider}
        `;
      }
    },
  };
}

const guard = createBudget();
async function call(fn, options, budget = guard) {
  const result = await budget.run(fn, options);
  if (result?.blocked) throw quotaError();
  return result;
}

module.exports = { guard, call, createBudget, runUsage, estimate, isQuotaError };
