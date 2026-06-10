# Vercel Web Analytics Configuration

This project has been configured to support Vercel Web Analytics.

## Setup Status

✅ **Package Installed**: `@vercel/analytics` v1.6.1 has been installed via pnpm
✅ **Dependencies**: All dependencies are properly configured in package.json

## Important: Dashboard Configuration Required

Since this project uses Vercel as a **proxy configuration** (forwarding requests to a backend server), the analytics script injection must be enabled through the Vercel Dashboard rather than code integration.

### How to Enable Analytics:

1. Go to your project in the Vercel Dashboard
2. Navigate to **Settings** → **Analytics**
3. Click **Enable Web Analytics**
4. Deploy your project

Once enabled, Vercel will automatically:
- Add routes at `/_vercel/insights/*`
- Inject the analytics script into HTML responses
- Track page views and web vitals

### Verification

After deployment, verify analytics is working by:
1. Visiting your deployed site
2. Opening browser DevTools → Network tab
3. Looking for requests to `/_vercel/insights/view`

### Documentation References

- [Vercel Web Analytics Quickstart](https://vercel.com/docs/analytics/quickstart)
- [Vercel Web Analytics Overview](https://vercel.com/docs/analytics)
- [Using Web Analytics](https://vercel.com/docs/analytics/using-web-analytics)

## Project Type

This is a proxy-only project that forwards all requests to `http://80.65.211.108:9090`. The backend server is responsible for generating the HTML content, and Vercel's analytics will be injected automatically when enabled via the dashboard.

## Notes

- The `@vercel/analytics` package is installed for documentation purposes and potential future use
- For proxy projects, framework-specific integration (React, Next.js, etc.) is not applicable
- Analytics data will be available in the Vercel Dashboard after accumulating user visits
