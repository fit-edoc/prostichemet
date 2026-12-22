"use client";

import { LineIcon } from "../common/LineIcon";

import * as React from "react";
import { Button } from "../ui/Button";
import { IcpProfile } from "../../types";

interface IcpEngineTabProps {
  icps: IcpProfile[];
  isIcpGenerating: boolean;
  onGenerateIcp: () => void;
}

export function IcpEngineTab({
  icps,
  isIcpGenerating,
  onGenerateIcp,
}: IcpEngineTabProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-normal tracking-tight workspace-ink">
            Ideal Customer Profile (ICP) Engine
          </h2>
          <p className="text-sm workspace-muted mt-1 font-normal tracking-tight">
            Review the industries, company sizes, and roles used to qualify leads.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={onGenerateIcp}
          isLoading={isIcpGenerating}
          leftIcon={<LineIcon name="target-user" className="w-3.5 h-3.5" />}
        >
          Regenerate ICP
        </Button>
      </div>

      {icps.length === 0 ? (
        <div className="p-8 rounded-md workspace-paper text-center space-y-3">
          <LineIcon name="target-user" className="w-8 h-8 workspace-text mx-auto" />
          <p className="text-sm workspace-muted font-normal tracking-tight">
            Create a target profile to choose which companies and contacts to look for.
          </p>
          <Button variant="primary" size="sm" onClick={onGenerateIcp}>
            Generate ICP Now
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {icps.map((icp) => (
            <div key={icp.id} className="p-5 rounded-md workspace-paper space-y-4">
              <div>
                <h3 className="text-sm font-medium tracking-tight workspace-ink">
                  {icp.title}
                </h3>
              </div>

              {/* Industries */}
              {icp.targetIndustries && (
                <div className="space-y-1.5">
                  <span className="text-sm workspace-muted block font-normal tracking-tight uppercase">
                    Target Industries
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {icp.targetIndustries.map((ind: string, i: number) => (
                      <span key={i} className="bg-zinc-700/10 workspace-text rounded-[2px] border-0 py-[2px] px-2 text-sm font-normal tracking-tight">
                        {ind}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Target Roles */}
              {icp.targetRoles && (
                <div className="space-y-1.5">
                  <span className="text-sm workspace-muted block font-normal tracking-tight uppercase">
                    Decision Makers
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {icp.targetRoles.map((role: string, i: number) => (
                      <span key={i} className="bg-purple-700/10 text-purple-600 rounded-[2px] border-0 py-[2px] px-2 text-sm font-normal tracking-tight">
                        {role}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Pain Points */}
              {icp.painPoints && (
                <div className="space-y-1.5">
                  <span className="text-sm workspace-muted block font-normal tracking-tight uppercase">
                    Core Pain Points
                  </span>
                  <ul className="space-y-1 text-sm workspace-text leading-relaxed font-normal tracking-tight">
                    {icp.painPoints.map((pain: string, i: number) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="workspace-muted">•</span>
                        <span>{pain}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
