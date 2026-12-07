export async function get(url: string): Promise<Response> {
  return await fetch(url);
}
