/** The inside of fake-indexeddb 6 that idb.ts reaches into. */
declare module '*/fake-indexeddb/build/esm/FDBFactory.js' {
  const F: { prototype: IDBFactory; new (): IDBFactory };
  export default F;
}
declare module '*/fake-indexeddb/build/esm/lib/Database.js' {
  const C: new (name: string, version: number) => object;
  export default C;
}
declare module '*/fake-indexeddb/build/esm/lib/Index.js' {
  const C: new (store: unknown, name: string, keyPath: unknown, multi: boolean, unique: boolean) => object;
  export default C;
}
declare module '*/fake-indexeddb/build/esm/lib/ObjectStore.js' {
  const C: new (db: unknown, name: string, keyPath: unknown, auto: boolean) => object;
  export default C;
}
