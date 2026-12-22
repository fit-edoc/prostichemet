# Current lead pipeline

## From company setup to CRM

1. **Set up the workspace and business profile.** The user signs in, saves their company, offer, audience and target region, and can import public details from their own website. The website is used as context and its domain is excluded from prospect discovery when it is saved on the company profile.
2. **Create an ideal customer profile (ICP).** The profile analyzer retrieves up to two relevant documents from shared and workspace knowledge. Gemini uses those excerpts and the business profile to produce up to three target segments. An unchanged profile can reuse its saved analysis. Each segment carries an industry, region, and optional technology or trigger keywords.
3. **Select candidates.** Find Leads loads the workspace's ICP and takes the top two segments. In public mode it reads the curated catalog of 14 companies across six industries and matches company categories to the segment industry labels. It excludes the user's domain, recently known CRM domains, and duplicate domains in the run. Public mode spends zero AI requests. The documented directories and tender portals are source references. There is no live importer for them.
4. **Check official websites.** The crawler fetches each candidate's homepage and selected first-party pages. The agent checks whether the extracted company name matches the candidate, whether the extracted location satisfies the workspace and segment regions, and whether fetched text contains an accepted industry term. If a check fails, the candidate is rejected with a reason.
5. **Rank the companies that pass.** The fit score grants 30 points for the industry match, up to 20 for location, up to 25 for segment keyword hits, and up to 25 for similarity between locally embedded homepage text and business-profile text. This score orders the qualifying companies. There is no minimum fit score for publication.
6. **Save qualified records.** A normal dashboard run saves selected companies to the workspace CRM with evidence, fit reasons, and any supported optional contact fields. Company qualification can pass without a contact. The public catalog supplies company domains and provenance, so it does not establish contact or mailbox verification.

[RAG retrieval](backend/src/services/ragService.js) · [Profile analyzer](backend/src/services/profileAnalyzer.js) · [Public discovery](backend/src/services/publicDiscovery.js) · [Public catalog](backend/src/services/publicProspects.json) · [Crawler](backend/src/crawler/crawler.js) · [Qualification and CRM storage](backend/src/services/researchAgent.js)

## What the MeraProfit dry run showed

The test used MeraProfit's bookkeeping, taxation, company formation, and compliance offer as context. It ran six manually selected Indian industry segments in three batches. Those test segments did not have technology or buying-trigger keywords. The test exported results to JSON and used zero AI requests and zero CRM writes. [Run data](newdata.json)

| Test segments | Proposed | Crawled | Qualified |
| --- | ---: | ---: | ---: |
| Logistics and manufacturing | 7 | 4 | 1 |
| Software and fintech | 4 | 3 | 0 |
| Ecommerce and healthcare | 3 | 2 | 0 |
| **Total** | **14** | **9** | **1** |

- **Five sites could not be crawled.** The recorded reasons include failed public requests, an unsupported response, and robots restrictions.
- **Five candidates failed the location check.** Four crawls returned no extracted location. One returned a US address, which did not satisfy the India target.
- **Three candidates failed the company identity check.** The crawler returned names such as Karkhana, Cashfree, and 1mg, while the catalog used Karkhana.io, Cashfree Payments, and Tata 1mg. The current normalization handles punctuation, spacing, and common legal suffixes, so these brand differences can still fail.
- **iThink Logistics qualified with 58 out of 100.** It received 30 for industry, 20 for region, and eight for homepage similarity. The run found no decision-maker or verified email for this company.

## Why the result is a weak sales lead

The public catalog provides known companies, broad sectors, and source links. A listing gives the crawler a domain to check. It does not supply evidence that a company needs MeraProfit's services or is ready to buy. The current mandatory checks establish company identity, geography, and industry. They do not establish company size or a relevant buying trigger.

For iThink Logistics, the evidence describes its logistics services. It provides no evidence of a current bookkeeping, tax, or compliance need. Because the test segments had no trigger keywords, the score was driven by industry, location, and general homepage similarity. The useful distinction for this pipeline is between a company that matches the target criteria and a prospect with a sourced reason to approach it.
