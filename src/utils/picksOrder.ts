export function orderPicks<T>(items: T[], order: string[] = [], getId: (item: T) => string): T[] {
  const ranks = new Map(order.map((id, index) => [id, index]));
  const rank = (item: T) => ranks.get(getId(item)) ?? order.length;
  return [...items].sort((a, b) => rank(a) - rank(b));
}
