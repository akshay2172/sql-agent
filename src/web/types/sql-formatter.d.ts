// sql-formatter is an ECMAScript module package. The web app is compiled as
// CommonJS, so declare the small part of it that the app uses.
declare module 'sql-formatter' {
  export function format (query: string, options?: Record<string, unknown>): string
}
