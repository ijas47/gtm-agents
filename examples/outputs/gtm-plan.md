# GTM plan: Relaywise (fictional example)

> Reconciles ad delivery reports across demand partners so ad ops stops doing it in spreadsheets.

## 1. Value proposition

Ad ops teams get one view of what each demand partner delivered and paid, checked line by line against their own ad server, without exporting files every week.


## 2. Ideal customer profile

Mid-size publishers and networks with more than five demand partners and a small ad ops team.

**Firmographics**

- 50 to 1,000 employees
- 5 or more programmatic demand partners
- at least one person whose job includes monthly revenue reconciliation

**Segments**

| Segment | Who | Buying triggers |
|---|---|---|
| Streaming publishers | Own video or CTV inventory, sell through many partners | new demand partner added, finance asks why numbers do not match, ad ops hire posted |
| Ad networks | Resell inventory from many publishers | publisher payout disputes, moving to a new ad server |

**Not a fit**

- publishers with one or two partners
- companies whose finance team already runs a data warehouse for this

## 3. How customers solve it today

- exporting CSVs from each partner and matching them in spreadsheets
- asking a data engineer for a one-off script that breaks when a report format changes
- not reconciling at all and accepting the partner's number

## 4. What sucks about that

- two to four days a month of manual matching
- discrepancies are found weeks after the money moved
- scripts depend on one person

## 5. How we do it better

- connectors for partner reports, so nothing is exported by hand
- line-level matching against the ad server with the gap explained
- alerts while the month is still open

## 6. Positioning

For **ad ops leads at publishers and networks** who to know they were paid for what they delivered, **Relaywise (fictional example)** is an ad operations tool that reconciles partner reports against the ad server automatically. Unlike spreadsheets and one-off scripts, keep working when a partner changes its report format.

## 7. Messaging

| Pillar | What we say | Proof we can show |
|---|---|---|
| Time back | Month-end reconciliation goes from days to an hour of review. | none yet, collect from the first three pilots |
| Money found | Gaps show up while you can still raise them with the partner. | none yet |
| No single point of failure | The process does not live in one person's script. | none yet |

## 8. Channels

| Channel | Why | First test | Metric |
|---|---|---|---|
| Founder-led outbound | small, well-defined market where names are findable | 100 scored accounts per segment, one message each | positive reply rate and meetings held |
| Ad ops communities and newsletters | buyers trade tool advice there | one useful post per week for six weeks | inbound conversations that mention the post |

## 9. Buyer personas

### Head of Ad Ops (champion and day-to-day user)

**Goals:** close the month on time; stop chasing partners

**Worries:** another tool to maintain; data access approvals

**Where to find them:** ad ops Slack groups; industry newsletters

### VP Finance (economic buyer)

**Goals:** revenue numbers they can sign off

**Worries:** cost; security review

**Where to find them:** finance peer groups

## 10. Customer journey

| Stage | Customer is trying to | Touchpoints | Our job | Moves on when |
|---|---|---|---|---|
| Notice | figure out why numbers do not match | outbound email, community post | name the problem in their words | replies or books a call |
| Evaluate | check it works on their partners | demo on their own reports | show a real gap in their data | agrees to a pilot |
| Pilot | close one month with it | onboarding call, weekly check-in | get the first month reconciled | signs |

## Open questions

- [ ] Which partners' report formats change most often?
- [ ] Does finance or ad ops own the budget in networks?
