/** Every model we tried was overloaded or rate limited. */
export class ProviderBusyError extends Error { name = "ProviderBusyError"; }
