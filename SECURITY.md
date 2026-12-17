# Security

ATECH SEO Tools fetches addresses that visitors type in, so the most serious bug it could have is one that
makes the server fetch something it shouldn't: a private or internal address, a cloud metadata endpoint,
another port, or a file. Every outgoing request goes through
[`src/lib/server/safe-fetch.ts`](src/lib/server/safe-fetch.ts); a way around it is exactly what we want to hear about.

## Reporting a problem

Please report it privately through **Security → Report a vulnerability** on this repository, not as a public issue.
Include the address or input you used and what the server did.

We'll reply within three working days, and once it's fixed we'll credit you in the release notes unless you'd
rather we didn't.

## Supported versions

Only the latest commit on `main`, which is what runs at https://seotools.atechwebsolutions.com.

## Please don't

- run automated scanners or load tests against the live site (run your own copy instead: see the README);
- test against sites you don't own through the live tools.
