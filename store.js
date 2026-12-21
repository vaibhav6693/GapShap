import { MongoClient } from "mongodb";
import { DatabaseSync } from "node:sqlite";
// Each record has a unique key and a logical collection. Keep both adapters equivalent.
export async function openStore(name) {
  if (process.env.MONGO_URI) {
    const db = (await new MongoClient(process.env.MONGO_URI).connect()).db(
      name,
    );
    return {
      get: async (c, k) => (await db.collection(c).findOne({ _id: k }))?.value,
      list: async (c) =>
        (await db.collection(c).find().toArray()).map((d) => d.value),
      put: (c, k, value) =>
        db.collection(c).replaceOne({ _id: k }, { value }, { upsert: true }),
      add: async (c, k, value) => {
        try {
          await db.collection(c).insertOne({ _id: k, value });
          return true;
        } catch (e) {
          if (e.code === 11000) return false;
          throw e;
        }
      },
      remove: (c, k) => db.collection(c).deleteOne({ _id: k }),
    };
  }
  const db = new DatabaseSync(process.env.DB_FILE || name + ".sqlite");
  db.exec(
    "CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, value TEXT, PRIMARY KEY(collection,id))",
  );
  return {
    get: (c, k) =>
      JSON.parse(
        db
          .prepare("SELECT value FROM records WHERE collection=? AND id=?")
          .get(c, k)?.value ?? "null",
      ),
    list: (c) =>
      db
        .prepare("SELECT value FROM records WHERE collection=?")
        .all(c)
        .map((d) => JSON.parse(d.value)),
    put: (c, k, v) =>
      db
        .prepare("INSERT OR REPLACE INTO records VALUES (?,?,?)")
        .run(c, k, JSON.stringify(v)),
    add: (c, k, v) =>
      !!db
        .prepare("INSERT OR IGNORE INTO records VALUES (?,?,?)")
        .run(c, k, JSON.stringify(v)).changes,
    remove: (c, k) =>
      db.prepare("DELETE FROM records WHERE collection=? AND id=?").run(c, k),
  };
}
