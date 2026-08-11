# Grammarly product lessons for Research Skimmer

Research date: 9 August 2026.

This note examines interaction patterns behind Grammarly's adoption. It does not propose copying Grammarly's brand, writing features, or broad AI-assistant strategy.

## Market signal

Grammarly's Chrome Web Store listing reports 35 million users, a 4.5 rating, and 43,100 ratings. The listing emphasizes that Grammarly works inside the browser, exposes improvements immediately, and lets users expand an item to learn why it matters.

Sources:

- [Chrome Web Store listing](https://chromewebstore.google.com/detail/grammarly-ai-writing-assi/kbfnbcaeplbcioakkpcpgfkobkghlhen?hl=en)
- [How Grammarly works](https://www.grammarly.com/how-grammarly-works)
- [Grammarly Editor guide](https://support.grammarly.com/hc/en-us/articles/360003474732-Grammarly-Editor-user-guide)
- [Importance and theme grouping](https://www.grammarly.com/blog/product/grammarly-writing-assistant-for-professionals/)
- [Why Grammarly limits bulk actions to less subjective suggestions](https://www.grammarly.com/blog/engineering/accepting-multiple-suggestions/)

The adoption lesson is workflow design, not feature count: remain in the user's working context, reveal a small number of important opportunities, connect each sidebar item to its location, explain details on demand, and leave the decision with the user.

## Transferable patterns

1. **Work where the user already is.** Grammarly assists inside the writing surface. Research Skimmer should keep the PDF dominant and avoid becoming a separate summary document.
2. **Lead with impact, then reveal depth.** Grammarly groups suggestions by importance and theme and hides nice-to-have items behind a deeper view. Research Skimmer should lead with findings, limitations, and interpretation boundaries while keeping methods and facts collapsible.
3. **Keep the sidebar and source synchronized.** Grammarly suggestion cards locate the underlined phrase. Research Skimmer's equivalent is a claim that jumps to an exact evidence passage.
4. **Use a guided review without removing control.** Grammarly can guide users through suggestions from the top of a document. Research Skimmer can offer an optional evidence trail while leaving every individual claim independently inspectable.
5. **Remember inspected items.** Grammarly distinguishes addressed suggestions. Research Skimmer can mark evidence links as viewed locally so readers know what they have personally checked.
6. **Customize presentation, not truth.** Grammarly adapts feedback to goals and audience. Research Skimmer's Plain English and Research Detail modes should change wording and density, never the underlying extracted evidence.
7. **Explain labels in plain language.** “Source linked,” “Partly linked,” and “Design inference” are clearer reader-facing descriptions than internal verification terminology.

## Implemented in this iteration

- An optional, collapsed **Review linked evidence** trail.
- Trail order: primary findings, limitations, interpretation boundaries, secondary findings, then methods.
- Unresolved claims and duplicate source targets are excluded from the trail.
- Previous, next, and done controls retain user control.
- Evidence links change to a quiet **Viewed page…** state after inspection.
- Evidence coverage is explicitly described as source-link coverage, not study quality.
- Support labels use shorter reader-facing wording.

All viewed state is session-local. This iteration adds no analytics, persistence, model calls, or backend fields.

## Patterns deliberately rejected

- No universal paper score or credibility score.
- No bulk “accept all” interpretation.
- No automatic dismissal of limitations or unresolved claims.
- No generic writing, rewriting, or chat assistant.
- No streaks, badges, or engagement gamification.
- No silent upload or background analysis.
- No feature expansion into citations, notes, collections, or literature search.

These would weaken the product's identity: understand one paper quickly and verify every important claim against its source.

## Later hypotheses, not MVP scope

If analytics are introduced with appropriate consent, useful product measures would be evidence-trail activation, completion, source-link clicks, repeat paper analyses, and unresolved-evidence rate. A local “not useful” control could eventually improve ranking, but it should not imply that the scientific claim itself is false.
