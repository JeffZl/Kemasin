/** The configured default warehouse if it is still offered, else the only one, else none. */
export function defaultWarehouse(warehouses: { id: string }[], configured: string | null): string {
  if (configured && warehouses.some((w) => w.id === configured)) return configured;
  return warehouses.length === 1 ? warehouses[0].id : "";
}
