/**
 * Settings for production builds (and unit tests). `ng serve` and development builds use
 * environment.development.ts instead; angular.json swaps the file.
 *
 * apiUrl has no trailing slash. '/api' means the API is served from the same domain as the site.
 * If it lives elsewhere, put its full address here, for example 'https://api.example.org/api'.
 */
export const environment = {
  apiUrl: '/api',
};
