// A feature's own opt-in stays separate from its payment credentials.
export function liveFeatureEnabled(stage: string | undefined) {
  return stage === "review" || stage === "public";
}
