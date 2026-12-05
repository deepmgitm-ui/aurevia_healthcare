# Website consultation form to Aurevia CRM

- Source: `components/ContactForm.tsx` powers the contact page, consultation dialog, and compact treatment callbacks.
- The browser POSTs the details once to the existing CRM route, `/api/website-leads` on `https://aurevia-crm.onrender.com`. A successful CRM response is required before a success message or thank-you redirect. The form does not automatically retry an unconfirmed request.
- In CRM, a new valid request appears under **Leads → Unassigned** with source **Added from Site**. A matching phone follows the existing duplicate-review path rather than adding another lead.
- EmailJS is a secondary best-effort notification after the CRM accepts the request. An email failure does not discard an accepted lead. Do not put CRM service keys in the static site or GitHub.
- Run `npm ci` (if dependencies aren't installed), then `npm run build`. Upload the **contents** of `out/` to the existing Hostinger site for `aureviahealthcare.com`, keeping `index.html`, `_next/`, and `.htaccess` at the root. Keep a backup of the previous deployment.
- After publishing, confirm the live contact page uses the new bundle. For a live end-to-end check, use approved synthetic contact details, confirm the row in CRM and record that it is a test; don't use a real patient's details.
