---
status: shipped
code:
  - src/core/auth/email-auth.service.ts
  - src/core/auth/email-auth.ts
  - src/core/auth/rate-limit.ts
  - src/core/auth/email-domains.ts
  - src/routes/login/index.tsx
  - src/core/users/users.service.ts
  - src/core/users/public-user.ts
tags: [foundation, accounts]
---
# Accounts and login

There are no passwords. People log in with their email address; the account is created the first time they log in.

```mermaid
sequenceDiagram
    actor Person
    participant Site
    Person->>Site: enter email address
    Site-->>Person: email with a login link and a 6-letter code
    alt click the link
        Person->>Site: open link
    else type the code
        Person->>Site: enter code
    end
    Site->>Site: create the account if new
    Site-->>Person: logged in for 7 days
    Site-->>Person: asked to complete the profile (if not done yet)
```

## Rules
- The link and the code are valid for **15 minutes** and work **once**. A new request replaces the previous one.
- After **5 wrong codes** the code is blocked; the person requests a new email.
- At most 3 login emails per address per 15 minutes, and 10 per network address per hour, against abuse.
- The operator can block email domains for new accounts (for example university addresses); a domain also covers its subdomains. Nobody with such an address can create an account, and they are told so instead of getting an email. People who already have an account with such an address keep logging in.
- A login lasts **7 days**.
- New accounts must complete their profile, location and (if one is set up) the onboarding survey before using the site ([[user-requirements]]).
- Nobody has a role by default; permissions come only from roles on scopes ([[scopes-and-roles]]).

## What others can see
- Other people only ever see a person's **public profile**: name, public thumbnail picture, badges ([[badges]]). Logged-in members also see the city and country the person lives in; guests never do. Email address, exact location, birth period, gender, food preference, photo consent and the full-size picture are private.
- Lists of who takes part (an event's participants, a scope's members) are shown to logged-in members only; guests see just the number.
- The member search in pickers returns names and thumbnails only, so the member list can't be harvested for email addresses.
- Platform admins can search the users list by email address, but the list shows no addresses; scope managers see members of their own scopes only.

## Decisions
- Email login instead of passwords: nothing to leak or reset, and every account has a verified address.
- Privacy is enforced where data is loaded, not where it is shown: pages about other people only ever receive the public profile.
- 2026-11: city and country are not private but internal: logged-in members see them on profile cards and participant lists, guests never do.
- 2026-12: blocked email domains stop only new accounts (#61), so existing members are not locked out. The trade-off: for a blocked domain the login page reveals whether an account exists; for every other address it still doesn't.
- 2026-11: who takes part is internal too: an event's participants and a scope's members are listed to logged-in members only; guests see the number.
