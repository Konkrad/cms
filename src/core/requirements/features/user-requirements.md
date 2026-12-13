---
status: shipped
code:
  - src/core/requirements/define.ts
  - src/core/requirements/core-requirements.ts
  - src/core/requirements/requirements.ts
  - src/core/requirements/requirements.service.ts
  - src/modules/events/requirements.ts
  - src/core/users/birth-period.ts
tags: [foundation, accounts, privacy]
---
# User requirements

Things a person must fill in or agree to before they can do something: complete their profile before using the site, or state their food preference before buying a ticket. Each one is asked once and remembered.

```mermaid
flowchart LR
    A["Person wants to<br/>do something"] --> B{"All requirements<br/>for this step done?"}
    B -- yes --> C["Go ahead"]
    B -- no --> D["Short form for each<br/>missing requirement"] --> C
```

## Which ones exist

| When | Requirement | Source |
|---|---|---|
| Using the site at all | Profile basics (name, birth period, gender, picture) | core |
| Using the site at all | Location (city, country) | core |
| Using the site at all | Onboarding survey, **only while the onboarding form has questions** ([[forms]]) | core |
| Buying a ticket / registering | Food preference, photo consent | [[ticket-checkout]] |

## Rules
- People give the **period** they were born in (e.g. 1990–1994), never their year of birth. The period length is 5 or 10 years, set per site; it is optional ("prefer not to say").
- The country of the location is taken from the address lookup and stored as the international two-letter code; anything that is not a country's code is refused.
- A person with a missing site-wide requirement is sent to the setup page first, and back to where they wanted to go afterwards.
- Answers are **private**. The person sees and changes their own in their settings; admins see them only where needed (organisers: the participant list of their event).
- When a requirement's questions change in a way that needs new answers, it gets a new version and **everyone is asked again**.
- A module's requirements apply only while the module is switched on.

## Decisions
- 2026-11: a birth period instead of the year of birth: less personal, and enough for statistics ([[statistics]]). 5 years by default, so a site can later switch to 10 and keep every answer (the other way round only refines new answers). Years entered before were dropped, not converted, and nobody is asked again.
- 2026-11: the country is stored as a country code, so it is shown in the site's language and counted the same way whatever language the lookup answered in (#138). Countries entered before as text were dropped, not converted, and nobody is asked again; the country comes back when people next change their location.
- **Open:** after the setup steps, a new user sometimes lands on the home page instead of the page they wanted (seen locally, listed in #121).
- Requirements are stored separately from the account, so a new module can ask for something without changing the account itself, and the site knows which version each person agreed to (important for consent).
