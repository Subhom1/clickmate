# Local attraction source decision

Decision date: 27 December 2026. Scope: a conditional Ireland pilot for the local catalog proposed in the [Explore plan](explore-improvement-plan.md). Dublin, Cork, and Galway are evaluation cities, not confirmed launch markets.

## Decision

Use **Wikidata for candidate place facts** and **individually approved Wikimedia Commons files for images**. Ingest on the server into ClickMate-owned attraction records; never query the public source during a user's Explore request. Start with a small reviewed catalog and an admin curation path. Do not launch an image-led city catalog until the coverage and rights gates below pass.

This source fits the need to retain stable ClickMate IDs and cached, reviewable content. [Wikidata's structured data is CC0](https://www.wikidata.org/wiki/Wikidata:Data_access). [Commons media has a separate license for each file](https://commons.wikimedia.org/wiki/Commons:Reuse); a Wikidata `P18` value alone does **not** grant image rights. This decision does not authorize displaying any unreviewed image.

## Coverage check

On 27 December 2026, the public [Wikidata Query Service](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual) returned these distinct candidates within 8 km of each evaluation city center. The sample required coordinates (`P625`), an image (`P18`), and a direct `instance of` (`P31`) value of museum (`Q33506`), park (`Q22698`), castle (`Q23413`), or tourist attraction (`Q570116`).

| City center, longitude latitude | Candidates |
| --- | ---: |
| Dublin, -6.2603 53.3498 | 36 |
| Cork, -8.4756 51.8985 | 11 |
| Galway, -9.0568 53.2707 | 5 |

Reproduce the sample by replacing the point in this bounded query and counting distinct `?place` results:

```sparql
SELECT (COUNT(DISTINCT ?place) AS ?count) WHERE {
  SERVICE wikibase:around {
    ?place wdt:P625 ?location.
    bd:serviceParam wikibase:center "Point(-6.2603 53.3498)"^^geo:wktLiteral;
                    wikibase:radius "8".
  }
  ?place wdt:P18 ?image;
         wdt:P31 ?type.
  VALUES ?type { wd:Q33506 wd:Q22698 wd:Q23413 wd:Q570116 }
}
```

These are **candidates, not publishable attractions**. The circle is not a city boundary. Classification, coordinates, image suitability, and license metadata may be missing or wrong. In particular, five Galway candidates are too few to assume useful coverage. A broader query finds more geotagged image-bearing items, but many are not attractions; expanding the type list needs editorial review, not automatic publication.

## Rights and operational limits

- Accept a photo for the initial pilot only after reviewing its Commons file page and [machine-readable image metadata](https://commons.wikimedia.org/wiki/Help:Machine-readable_data). Permit verified CC0, public-domain, or CC BY files; reject ambiguous, noncommercial, no-derivatives, or missing rights metadata. A machine-readable license field is a screening aid, not final proof. [CC BY allows commercial use with attribution](https://creativecommons.org/licenses/by/4.0/); keep the creator, title when supplied, file-page URL, license name/version/URL, and any required credit with the image. Preserve a rights review timestamp and reviewer. Review personality/privacy concerns and takedown reports separately from copyright.
- Store the approved image and its attribution as a unit. Show a neutral placeholder if the image is removed, its rights are disputed, or metadata cannot be verified. Do not silently substitute an unrelated photo. Keep source IDs and URLs for audit, but expose ClickMate's own stable attraction IDs to clients.
- Run a bounded refresh job with a descriptive User-Agent, caching, backoff, and `Retry-After` handling. The [public query service has processing, concurrency, and timeout limits](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual); it is unsuitable as an uncached request-time dependency. The [Wikimedia API usage guidelines](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines) also require considerate access. Throttle ingestion and record last successful refresh, stale status, failures, removals, and source changes. Recheck image rights and attribution when a file changes.
- There is no per-place Wikidata license fee for the CC0 facts and no negotiated image license fee for a file whose open license permits the intended use. The actual cost is ingestion compute, storage, image delivery, monitoring, and human rights/content review. Measure those before scaling. Public services have limits and no committed capacity for this product; host a compliant mirror or choose a paid provider if growth outstrips the public service. Reassess terms and cost before changing providers.

[Google Places](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing) was considered for broader discovery, but its metered API and [content storage restrictions](https://developers.google.com/maps/documentation/places/web-service/policies) need a separate commercial and architecture review before it could serve as ClickMate's retained canonical catalog. Its [photo API also requires attention to expiring photo names and attribution](https://developers.google.com/maps/documentation/places/web-service/place-photos). It is not the fallback for this pilot.

## Fallback and release gate

An admin may add or license a place and its image independently when a city is sparse. If an image cannot be approved, display a place only with an intentional placeholder and source credit; if place facts are uncertain, keep it unpublished. A provider outage must serve the last approved catalog with its freshness state; it must not insert unreviewed results. Allow an admin to unpublish a place or image promptly.

Before enabling each city, target at least 10 current, distinct, approved attractions, with approved images for at least 80% of them. Record the actual publishable count and review whether the mix is useful to a newcomer. Verify every displayed image's rights and attribution in the actual client, confirm the refresh job stays within observed source limits, and set a documented monthly cost/egress budget and alert. The candidate counts above do not satisfy this gate, especially for Galway. City selection must remain manual until a separate location permission flow exists.

The next backend tasks are canonical records, ingestion, and a paginated catalog. Exact dates and times remain optional search inputs for flexible planning; this source provides places, not trustworthy opening hours or event schedules. Do not describe a place as open at a selected time unless a separately verified hours source and timezone-aware contract exist.
