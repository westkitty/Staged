// tests/stub/loader.mjs — resolve 'three' to the headless stub.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return { url: new URL('./three.mjs', import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
