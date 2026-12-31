# Age eligibility and consent decision register

Status: legal/privacy decision pending. Zevunio preserves the provisional adult-only pilot restriction. Class 11 or Class 12 onboarding does not assert age and does not authorize a minor account. No date of birth is collected by default. No real identity-document collection is authorized by this register.

| Decision | Current source behavior | Owner/legal decision needed | Acceptance evidence |
| --- | --- | --- | --- |
| Pilot eligible ages | Adult-only acknowledgement is required by the current protected student gate. It is an acknowledgement, not independent age verification. | Confirm operational eligibility, exceptions and how the declaration is communicated. | Browser, Android and server/RLS checks deny underage or absent acknowledgement without inferring age from class/year. |
| Children under Indian law | DPDP Act 2023 defines a child as a person who has not completed 18 years. The final applicability and commencement of provisions must be assessed by qualified Indian counsel. | Determine service role, lawful processing, verifiable parental consent, safety restrictions and any notified exemptions. | Approved policy and flow tests before any minor access feature is enabled. |
| Parent/guardian consent | Not implemented. | Define identity/authority verification, separate guardian records, withdrawal, age-transition, disputes and contact safety. | Security review and synthetic guardian-consent acceptance. |
| Academic year vs age | Academic class/year is not treated as age proof. | No policy change needed for this principle. | Regression that Class 11/12 never changes role, pilot consent or age state. |
| Notice and consent versioning | Existing pilot acknowledgement and feature-specific recognition/leaderboard consent are versioned in their respective systems. | Consolidate notice purposes and consent register without making necessary processing contingent on unrelated optional consent. | Version, timestamp, purpose, withdrawal and public visibility tests. |
| Restriction and appeal | Current restrictions and appeal flows use server-side authority. | Define child-safe notices and escalation, support and appeal SLA. | Current-role authorization, privacy and appeal tests. |
| Campus Ambassador eligibility | Membership and feature gates remain server controlled. | Decide whether minor participation is ever supported and which programme-specific controls apply. | No expansion until policy and safeguarding review. |
| Age assurance | No automated age/identity verification is represented. | Choose proportionate age assurance, data minimization, false-positive/negative review and retention. | Independent threat/privacy assessment before collecting age evidence. |

## Official source and effective dates

The Digital Personal Data Protection Act, 2023 defines “child” as an individual who has not completed 18 years. The DPDP Rules, 2025 were published on 13 November 2025 and specify staged commencement: Rules 1, 2, and 17–21 on publication; Rule 4 one year later; and Rules 3, 5–16, 22 and 23 eighteen months after publication. These dates are a schedule in the Gazette, not a legal determination of Zevunio's obligations. Counsel must confirm applicability, commencement notices, interaction with other laws and operational requirements.

- [MeitY / Gazette, Digital Personal Data Protection Act 2023](https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf)
- [MeitY / Gazette, Digital Personal Data Protection Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)

Do not enable real under-18 accounts, collect date of birth by default, or collect minors' identity evidence before written privacy/legal approval and implemented safeguarding controls.
