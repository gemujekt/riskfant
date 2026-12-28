# riskfant: the risk model

[Back to the overview](../README.md) | [Functions in detail](FEATURES.md) | [Architecture and security](ARCHITECTURE.md) | [Frequent questions](FAQ.md)

Every risk value in riskfant can be recalculated by hand. This page explains the three factors and their scales, how the sum becomes a risk level, how inherent and residual risk relate to measures, how the results view is derived from the individual ratings, and where the model ends. It describes the standard model of version 1.1.0. riskfant also offers two further reviewed models, a 3 × 3 matrix and a compact model, which your organization can assign to an assessment and adapt with its own assessment notes and standard measures; see [Other risk models](#other-risk-models). How the ratings reach the measures register, the reports and the exports is described in [Measures register, reports and exports](#measures-register-reports-and-exports).

## Contents

1. [The model in one minute](#the-model-in-one-minute)
2. [The three factors and their scales](#the-three-factors-and-their-scales)
3. [From the sum to the risk level](#from-the-sum-to-the-risk-level)
4. [Why the model adds](#why-the-model-adds)
5. [Inherent risk and residual risk](#inherent-risk-and-residual-risk)
6. [What measures do to the residual risk](#what-measures-do-to-the-residual-risk)
7. [When a rating counts](#when-a-rating-counts)
8. [Worked examples](#worked-examples)
9. [How the results view is derived](#how-the-results-view-is-derived)
10. [Measures register, reports and exports](#measures-register-reports-and-exports)
11. [Edge cases](#edge-cases)
12. [Other risk models](#other-risk-models)
13. [The same scoring outside the application](#the-same-scoring-outside-the-application)
14. [Limits of the model](#limits-of-the-model)
15. [Related](#related)

## The model in one minute

In the standard model, the risk value of a threat is the sum of three factors:

```text
risk value = likelihood to occur + exploitability + protection need
```

| Factor | Range | Set per threat |
|---|---|---|
| Likelihood to occur | 0 to 4 | Twice: once for the inherent risk, once for the residual risk |
| Exploitability | 0 to 4 | Twice: once for the inherent risk, once for the residual risk |
| Protection need | 0 to 3 | Once: it applies to both ratings |

The sum lies between 0 and 11 and is mapped to one of four risk levels: low (0 to 5), medium (6 to 8), high (9 to 10) and critical (11).

You rate each relevant threat twice. The inherent risk is the risk without measures, the residual risk is the risk that remains with the measures actually implemented. riskfant never changes a value on its own. It calculates the sum, shows the level and points out ratings that do not fit together.

## The three factors and their scales

Each factor has a short info text in the application, next to its scale in the "Assessment" tab of a threat. The texts below follow those definitions.

### Likelihood to occur

How likely the threat is to occur within the assessment period, which defaults to twelve months. Consider exposure, the capability of threat actors, known incidents and the existing conditions. The value is an estimate, not a certainty.

| Value | Label in the application |
|---|---|
| 0 | Not occurred |
| 1 | Low |
| 2 | Medium |
| 3 | High |
| 4 | Very high |

### Exploitability

How easily the threat can become effective when an attack is attempted. Assess the required preconditions, the skills and access needed, the technical complexity and the barriers that exist. Rate it separately from the likelihood and from the size of the damage.

| Value | Label in the application |
|---|---|
| 0 | Not exploitable |
| 1 | Low |
| 2 | Medium |
| 3 | High |
| 4 | Very high |

### Protection need

The potential size of the damage if confidentiality, integrity or availability are impaired, including the consequences for affected persons, such as harm to health, safety or fundamental rights. The most severe possible consequence decides. The level names also state the matching confidentiality class.

| Value | Label in the application | Confidentiality class |
|---|---|---|
| 0 | S0, Low | Public |
| 1 | S1, Medium | Internal |
| 2 | S2, High | Confidential |
| 3 | S3, Critical | Strictly confidential |

> [!NOTE]
> The application defines each factor as a whole and names the steps as shown above. It does not prescribe fixed criteria such as frequencies or amounts of money for the individual steps. If your organization has such criteria, record them in your own guidance and refer to them in the "Risk justification" of the threat, so that different assessors use the scale in the same way.

## From the sum to the risk level

The three values are added. The result is compared with the upper bounds of the levels, from the lowest level upwards. The bounds are inclusive.

| Risk value | Risk level | What it takes to get there |
|---|---|---|
| 0 to 5 | Low | For example protection need 1 with likelihood 2 and exploitability 2 |
| 6 to 8 | Medium | For example likelihood 3 and exploitability 3 with protection need 0 |
| 9 to 10 | High | Not reachable with protection need 0 |
| 11 | Critical | Only when all three factors are at their maximum: 4 + 4 + 3 |

Two consequences follow directly from the arithmetic and are worth knowing before you start:

- **The protection need sets a ceiling.** With protection need 0 the highest possible value is 8 (medium). With 1 it is 9 (high), with 2 it is 10 (high). Only protection need 3 can reach 11 (critical).
- **The protection need sets a floor.** With protection need 3, a threat stays low only while likelihood and exploitability together do not exceed 2.

"Risk levels" in the threats view shows the levels of the active model at any time.

## Why the model adds

The standard model adds its factors instead of multiplying them. The source code describes it as the additive three-factor model with the value range 0 to 11 and four levels. The properties that follow from that choice are:

- **Each step counts the same.** One step on any scale changes the risk value by exactly one. A reviewer can see at a glance why a threat moved from 9 to 8.
- **A zero does not erase the rest.** In a product, a single zero would set the whole risk to zero. In the sum, a threat with "Not occurred" still carries its exploitability and its protection need. This matters for threats that have not been observed yet but would be easy to exploit.
- **The scale is small and complete.** Twelve possible values, four levels, no rounding. The whole mapping fits into the table above.
- **Protection need is visible as its own term.** What is at stake is not hidden inside an impact estimate per threat. It is one explicit value that shifts both ratings by the same amount.

The price of this simplicity is discussed under [Limits of the model](#limits-of-the-model).

## Inherent risk and residual risk

Each relevant threat has two ratings.

- **Inherent risk** is the risk level before measures are credited. Planned or merely selected measures must not reduce this value. Rate it first.
- **Residual risk** is the remaining risk with the measures actually implemented. Planned measures count only once they are implemented.

The protection need is shared. In the application the note under its scale reads "Applies to both areas." Measures change how likely a threat is and how easily it can be exploited. They do not change what is at stake.

```mermaid
flowchart LR
  P[Protection need] --> I[Inherent risk]
  L1[Likelihood before] --> I
  E1[Exploitability before] --> I
  M[Implemented measures] -. your judgement .-> L2[Likelihood after]
  M -. your judgement .-> E2[Exploitability after]
  P --> R[Residual risk]
  L2 --> R
  E2 --> R
  I --> C{Plausibility notes}
  R --> C
  M --> C
```

While no measure is effective yet, "Adopt inherent risk as residual risk" copies likelihood and exploitability from the inherent rating to the residual rating. The button is available once the inherent risk is fully rated.

## What measures do to the residual risk

This is the part of the model that is most often misread, so it is stated plainly:

> [!IMPORTANT]
> Measures never lower a value automatically. There is no reduction factor per measure and no formula that derives the residual risk from the number or the status of measures. You set the residual likelihood and the residual exploitability yourself, and riskfant points out when no measure or only planned measures stand behind a lower rating.

The check works on three inputs per threat: the inherent risk value, the residual risk value and the measures documented for the threat. Measures are documented in two places: as linked measures in the "Measures" tab of the threat and as entries of the measures register that are linked to the threat.

### The measure basis of a rating

| Measure basis shown in the results | Condition |
|---|---|
| Implemented | At least one linked register measure has the status implemented or verified effective, or at least one measure planned at the threat has the status implemented, for example from an adopted AI proposal |
| Planned | No implemented measure, but at least one measure is linked in the register or planned at the threat and is open, planned or in progress |
| None | No measure is documented for the threat |

Only implemented measures justify a lower residual risk. Until a measure is implemented, the residual risk stays at the level of the inherent risk or at the level that other, implemented measures achieve. Measures that are rejected, deferred or replaced by a risk acceptance do not count at all. Explain the effect of the implemented measures in the risk justification of the threat.

### The three plausibility notes

| Situation | What riskfant shows |
|---|---|
| The residual risk value is below the inherent risk value and no documented measure supports the reduction | A review note at the threat: link a measure or check the residual risk. The threat is counted in the results under "Reductions without measure evidence". |
| The residual risk value is below the inherent risk value, and the documented measures are planned or in progress, none is implemented | A note at the threat and in the results that planned measures count only once they are implemented. |
| At least one linked measure is verified effective, but the residual risk value still equals the inherent risk value | A note that the confirmed effectiveness does not show in the rating yet. |

The notes are display only. They never change a risk value, a rating or the status of a measure. They are raised only when both ratings of the threat are complete.

### How a measure reaches the rating in practice

1. Rate the inherent risk.
2. Add recommended measures from the catalogue or your own measures in the "Measures" tab. Linked measures appear in the measures register with status and owner.
3. Decide which factor the measure acts on. A filter on incoming content mainly lowers exploitability. Restricting who can reach the system mainly lowers the likelihood.
4. Set the residual values accordingly and record the reasoning in the risk justification.
5. Keep the status of the measure current in the register. A rejected or deferred measure is no evidence for a reduction, so check the residual rating again when a measure is dropped.

## When a rating counts

A rating has a risk value only when all factors are chosen. Until then the threat is open or partly rated, it has no risk value, and key figures, matrices and exports state the assessment status instead of a number.

| State | Meaning |
|---|---|
| No relevance decision | The threat is neither relevant nor not relevant yet. Rating fields are locked until you answer "Is this threat relevant to the system?" with Yes. |
| Not relevant | No rating. You give a rationale for why the threat does not apply. |
| Partly rated | At least one factor of the rating is missing. The application lists what is still missing. |
| Assessed | All three factors are chosen. The risk value and the risk level are shown. |

The assessment of the threats is complete once every threat has a relevance decision and every relevant threat has an assessed inherent risk and an assessed residual risk. While a residual risk is open, the residual risk figures stay incomplete.

## Worked examples

All systems and ratings below are fictitious.

### Example 1: a public assistant and indirect prompt injection

A public assistant answers customer questions from a knowledge base. For the threat "Indirect Prompt Injection via External Content", the team rates:

| | Protection need | Likelihood | Exploitability | Risk value | Level |
|---|---|---|---|---|---|
| Inherent | 3 | 4 | 4 | 11 | Critical |
| Residual, first rating | 3 | 3 | 3 | 9 | High |
| Residual, after a further measure | 3 | 3 | 2 | 8 | Medium |

The first residual rating rests on one measure: external content is processed only from vetted sources. After the team also processes external content in an isolated environment without access to tools, it rates the exploitability lower, and the residual risk falls from high to medium. Both measures are catalogue recommendations for this threat.

The animation shows the same steps for another threat, the dependency on AI providers: a measure is adopted and implemented, then the residual risk falls from medium (6) to low (5).

<img src="media/riskfant-threat-assessment-en.webp" alt="Animated: a measure is adopted and implemented, then the residual risk of a threat is rated lower" width="920">

### Example 2: the same threat in an internal tool

An internal assistant summarizes documents that only employees upload. The information is classified as internal, so the protection need is 1.

| | Protection need | Likelihood | Exploitability | Risk value | Level |
|---|---|---|---|---|---|
| Inherent | 1 | 3 | 3 | 7 | Medium |
| Residual | 1 | 2 | 2 | 5 | Low |

The comparison with example 1 shows the effect of the shared factor: the threat and the measures are similar, but the lower protection need moves both ratings down by two.

### Example 3: how far the protection need moves a rating

One threat, rated with likelihood 2 and exploitability 3, and the same threat rated at the maximum of both scales:

| Protection need | 2 + 3 + protection need | Level | 4 + 4 + protection need | Level |
|---|---|---|---|---|
| 0 | 5 | Low | 8 | Medium |
| 1 | 6 | Medium | 9 | High |
| 2 | 7 | Medium | 10 | High |
| 3 | 8 | Medium | 11 | Critical |

A system that only handles public information cannot produce a high or critical value in this model. If that does not match your view of a threat, the protection need is probably set too low: it also covers harm to persons, not only confidentiality.

### Example 4: a reduction without a measure

| | Protection need | Likelihood | Exploitability | Risk value | Level |
|---|---|---|---|---|---|
| Inherent | 2 | 2 | 3 | 7 | Medium |
| Residual | 2 | 1 | 2 | 5 | Low |

No measure is linked to the threat. The rating is stored as entered, but the threat shows the review note, the results list marks it with "Review note", and the key figure "Reductions without measure evidence" counts it. The note disappears when the residual values are corrected or when an implemented measure is linked. With a planned measure, the note that planned measures do not count yet takes its place.

### Example 5: a verified measure without an effect on the rating

| | Protection need | Likelihood | Exploitability | Risk value | Level |
|---|---|---|---|---|---|
| Inherent | 2 | 3 | 3 | 8 | Medium |
| Residual | 2 | 3 | 3 | 8 | Medium |

A linked measure has the status verified effective. riskfant notes that the confirmed effectiveness does not show in the rating. Either the residual rating was never revisited, or the measure acts on something the three factors do not capture. Both are worth a sentence in the justification.

## How the results view is derived

The results view sums up the ratings of all relevant threats. It does not change any value.

<img src="media/riskfant-view-results-en.webp" alt="Results view: the decision notice, the key figures for relevant threats by residual risk level and the inherent risk matrix" width="920">

### Key figures

The key figures and matrices appear with the first rating of a relevant threat. While ratings are missing, a note says how many.

| Figure | Derivation |
|---|---|
| Relevant threats | Threats with the relevance decision Yes, shown against the number of threats in the active catalogue |
| One tile per risk level | Number of relevant threats whose assessed residual risk lies in that level. The line below shows the count for the inherent risk. While only inherent risks are rated, the tiles count these. |
| Mean | Arithmetic mean of the risk values, inherent next to residual, over those relevant threats for which both ratings are assessed. Using the same threats on both sides keeps the two numbers comparable. |
| Reductions without measure evidence | Number of relevant threats with the first plausibility note above |

The sentence above the key figures follows fixed rules. If at least one assessed residual risk is high or critical, it reads "Decision required", states how many of them are decided and names the next step. Once all of them are decided, it says so. If none is high or critical but threats are still undecided or not fully rated, the result is marked as preliminary. Only a complete assessment without high or critical residual risks gets the plain statement "No assessed residual risk is high or critical."

### Risk matrices

There is one matrix for the inherent risk and one for the residual risk.

- **Axes.** Rows are the likelihood to occur with the highest value at the top, columns are the exploitability. The protection need has no axis of its own.
- **Content of a cell.** Every relevant threat with an assessed rating is placed in the cell of its two values. The large number is the count of threats in the cell. The small line below is their risk value, or the range of their risk values when threats with different protection needs share a cell.
- **Colour.** The cell takes the colour of the highest risk level among its threats. Because the level includes the protection need, two cells with the same position can have different colours in different assessments.
- **Interaction.** Selecting a cell limits the list below to its threats.

A cell at likelihood 3 and exploitability 3 can therefore hold a threat with the value 6 and one with the value 9. The cell shows the count 2, the range 6 to 9, and the colour for high.

The small matrix in the "Assessment" tab of a single threat uses the same axes. It marks the inherent rating with I and the residual rating with R, and its background shows the level each cell would have with the protection need of this threat.

### List and comparison

The list shows all relevant threats, assessed ones first, sorted by residual risk, with the change from inherent to residual risk, the measure basis and the status in the register. The [comparison](FEATURES.md) sets the current residual risks against a saved baseline; it requires that both states use the same risk model.

## Measures register, reports and exports

The ratings do not end in the results view. They feed three further places, and none of them changes a value.

### Measures register

The register under "Management" lists every measure of the assessment, whether it comes from a threat, an obligation of the EU AI Act Check, a checkpoint of the GDPR Check or was created in the register itself. For the risk model, one property matters: an implemented register measure linked to a threat supports that threat's residual risk, as described in [What measures do to the residual risk](#what-measures-do-to-the-residual-risk). Its status decides the measure basis shown in the results (implemented, planned or none). Measures are never deleted; a rejected or deferred measure stays in the register with its decision and no longer counts. The register exports as CSV, following the filters you have set; column headers, status and dates are in the interface language.

### Reports

| Report | What it takes from the risk model |
|---|---|
| PDF report of the AI Risk Check | Both risk matrices, every assessed threat with inherent and residual risk, its risk level and linked measures, and the decisions on high and critical residual risks. The document information names the formula of the active model. |
| Word report | The same chapters as an editable document, for several checks at once and in German or English |
| Comparison report (PDF, XLSX) | Per threat, the change of the residual risk against the baseline. Both states must use the same model. |
| Evidence package (ZIP) | The reports of the checks that were used from one frozen state, the machine-readable state and a checksum list |

Reports show the measures linked to a threat, an obligation or a checkpoint of the module they cover. The reports of the AI Risk Check list measures without any link in a section of their own. The reports contain what is available; with "Select contents" you can leave out chapters.

### Exports

| Export | What it takes from the risk model |
|---|---|
| Excel workbook | Every threat with the factors of both ratings, the risk value and the risk level, the measures and the framework references. The workbook states the formula and the level ranges of the active model in words. |
| CSV export | The risk assessment per threat and the register of linked measures |
| Risk matrix as an image (SVG, PNG) | Both matrices side by side, for example for slides |
| Field-mapped export (CSV, JSON) | The fields you map to the columns of your own tools |
| Full export and project file (JSON) | The complete, re-importable state, including the risk model of the assessment |

Because every report and export follows the model of the assessment, an assessment with the 3 × 3 matrix shows likelihood and impact on its axes and the levels of that model. All formats and their audiences are listed in [FEATURES.md](FEATURES.md#exports-and-reports).

## Edge cases

- **Residual risk above the inherent risk.** This is a valid rating and is stored as entered. Because measures usually lower a risk, the application asks you to check the values or to record the reason in the justification. The note disappears once a justification is documented.
- **Residual risk equal to the inherent risk.** Correct while no measure is effective. No note appears unless a linked measure is already verified effective.
- **Zero values.** A threat rated 0 for likelihood and exploitability still has the value of its protection need. Zero is a rating, not an empty field: a threat without any chosen value has no risk value at all.
- **A rating at a level boundary.** One step can change the level: 8 is medium, 9 is high. Treat ratings next to a boundary with the same care as the ones above it, and say in the justification what would move them.
- **Changing the protection need later.** Because the factor is shared, changing it moves the inherent and the residual value of that threat by the same amount. The difference between the two stays the same.
- **Merged threats.** When a newer catalogue merges a threat into another one, details stored on the merged threat stay part of the result and are completed at the threat it was merged into. See [CATALOGUE.md](CATALOGUE.md#versioning).
- **Own threats.** Custom threats are rated exactly like catalogue threats and appear in the same figures and matrices.

## Other risk models

The standard model fits most assessments. If your organization works with a different method, riskfant offers two further models. The application accepts only these reviewed models, not arbitrary formulas, so that results stay comparable and can be recalculated by hand.

| Model | Factors and combination | Risk levels |
|---|---|---|
| Standard model | Protection need 0 to 3, likelihood to occur 0 to 4, exploitability 0 to 4, added | Low 0 to 5, medium 6 to 8, high 9 to 10, critical 11 |
| 3 × 3 matrix | Likelihood 1 to 3 multiplied by impact 1 to 3. The protection need is still recorded, but as classification only: it does not count toward the risk value. | Low 1 to 2, medium 3 to 4, high 6, critical 9 |
| Compact model | Likelihood to occur, exploitability and protection need, each 0 to 3, added | Low 0 to 3, medium 4 to 5, high 6 to 7, critical 8 to 9 |

In the 3 × 3 matrix only the products 1, 2, 3, 4, 6 and 9 can occur, which is why the levels high and critical each have a single value.

### Adapting a model to your organization

The model is chosen and adapted under "Customization" in the portfolio. A customization profile contains:

- **the risk model** of the assessment, one of the three above;
- **your own assessment notes** for the factors and for the inherent and residual rating, with description, examples and assessment rules in German and English. While you rate, they appear below the general help of the factor, marked as a note from the portfolio profile;
- **your own standard measures**, with objective, test procedure, expected evidence, owner role and the threats they address. They appear at those threats as a section of their own next to the recommended measures of the catalogue.

A guided dialog creates the profile in five steps: master data, risk model, notes, measures, and check and save. No knowledge of JSON is needed. A profile can also be imported as a file; it is checked entirely locally for structure, size, texts in both languages, measures and permitted risk models. The check assesses technical usability, not whether the profile suits your organization.

### What stays fixed

- Assigning a profile copies its current version as a fixed state into exactly one assessment. Later changes to the profile take effect only after a new assignment.
- Changing the model after the assessment has begun is prevented, so that values stay comparable.
- A comparison baseline must use the same model.
- Without a profile, the standard model applies.

Each threat shows which factors apply and how they are combined when you assess it, and the results, the help, the reports and the exports follow the active model. See "Customization" in the [user manual](../manual/USER-MANUAL.md#portfolio) and [FEATURES.md](FEATURES.md#customization-your-own-risk-model-measures-and-notes).

## The same scoring outside the application

`riskfant assess` in [`open-core/`](../open-core/README.md) applies the same factors and the same levels to a `riskfant.yaml` in your repository. The factors and the bounds of the levels are also written into the catalogue file, in its `scoring` block, and the command line reads the levels from there.

An excerpt of a system description:

```yaml
protectionNeed: 2            # system-wide, can be overridden per threat
policy:
  failOn: high               # low, medium, high, critical or none
threats:
  T-010:
    inherent: { likelihood: 3, exploitability: 4 }   # 3 + 4 + 2 = 9, high
    residual: { likelihood: 2, exploitability: 2 }   # 2 + 2 + 2 = 6, medium
    mitigations:
      T-010.mit.1: implemented
```

Three differences to the application are worth knowing:

- The check is made against the residual risk. With `failOn: high`, a residual risk of level high or critical makes the run fail. `maxScore` sets a numeric limit instead of or in addition to the level.
- If a threat has an inherent rating but no residual rating, the residual risk is derived from the inherent values and the report contains a warning.
- A time-limited acceptance (`acceptedUntil`) turns a threshold violation into a note until the date has passed.

As in the application, a residual risk below the inherent risk that no implemented measure supports is pointed out and does not change the result. The file names measures of the catalogue only, so a justification is enough where an own measure is behind the reduction.

Details are in [AUTOMATION.md](AUTOMATION.md).

## Limits of the model

The risk value is a structured judgement, not a measurement. Read results with these limits in mind:

- **Ordinal scales.** The steps are ordered, but the distance between them is not defined. A value of 8 is not twice as risky as a value of 4, and the mean in the results view is an indicator for the direction of change, not a quantity.
- **Equal weights.** One step of likelihood weighs as much as one step of protection need. If your organization weighs impact more heavily, the standard model will rank some threats differently than you would.
- **No aggregation across threats.** Threats are rated one by one. The model does not add up risks, and it does not model chains in which one threat enables another. The catalogue records such relations for your orientation; the rating stays per threat.
- **One protection need per threat.** The factor condenses confidentiality, integrity, availability and harm to persons into the most severe consequence. Details that matter for a decision belong in the justification.
- **Measure effect is a judgement.** riskfant checks that a reduction is backed by a documented measure. It does not verify that the measure works, and it does not test your system technically.
- **Estimates differ between people.** Two teams can rate the same threat differently. Shared criteria, the four-eyes principle and documented justifications reduce this, the model alone does not.
- **A snapshot.** A rating describes one state of the system and of the threat landscape. Saved versions and the comparison show how it changes over time.

How to read results responsibly:

1. Look at high and critical residual risks first. They need an explicit decision by those responsible: further measures or a documented risk acceptance.
2. Check the key figure "Reductions without measure evidence" before you rely on the residual figures.
3. Read the justification of a rating together with its number. The number orders, the justification explains.
4. Treat "low" as "low under the stated assumptions", not as "no action needed".

riskfant is guidance for self-assessment. It is not legal or professional advice, and it does not make a binding conformity determination.

## Related

- [FEATURES.md](FEATURES.md): all functions of the application in detail
- [CATALOGUE.md](CATALOGUE.md): the threat catalogue, its measures and the recommendation by system profile
- [REGULATION.md](REGULATION.md): the EU AI Act Check and the GDPR Check
- [AUTOMATION.md](AUTOMATION.md): command line, GitHub Action and MCP server
- [GLOSSARY.md](GLOSSARY.md): terms such as inherent risk, residual risk and risk group
- [User manual: Assessing threats](../manual/USER-MANUAL.md#bedrohungen) and [Results](../manual/USER-MANUAL.md#auswertung)
