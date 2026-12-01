# Project rules

- License-scoped client notices mount inside LicenseGate only after successful validation; recipient rules and acknowledgement guards live in a tested helper so unrelated customers are not interrupted.
- Downloadable notice images use Lovable Assets pointers; acknowledgement follows a successful file fetch and browser download request, not a claim that the browser has saved the file.
- License validation returns a global access lock when every existing license is suspended; the gate checks this without a stored key so a cleared browser cannot miss the denial screen.
- CompanyWorkspace mounts only inside the validated license gate and remounts company-dependent tools on selection; selection organizes data and never grants license access.
- Pricing rows use company_scope plus the network address, while browser lists, drafts and optimization history use company-specific keys preserving legacy keys for the original company; this prevents company switches from mixing data.
- Keep uploaded MaxCut catalog records lossless and route both cutting-list CSV exports through the tested pure builder; exact catalog Name fields are required for imports.
- Admin access uses a server-only password, rate-limited sign-in, and hashed revocable sessions checked by manage-licenses for every admin action; browser flags never grant access, and no profile account is created.- Company pricing tables (ip_company_settings, ip_material_prices, ip_edging_prices) have no public policies; the browser uses src/lib/pricingApi.ts -> company-pricing function, which requires an active license key and forces ip_address + company_scope server-side, so prices are never openly readable or writable.
