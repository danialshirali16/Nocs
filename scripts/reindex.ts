import path from "node:path"

const dataIndex = process.argv.indexOf("--data")
if (dataIndex >= 0 && process.argv[dataIndex + 1]) {
  process.env.FOLIO_DATA_DIR = path.resolve(process.argv[dataIndex + 1])
}

async function main() {
  const { reindexAll } = await import("@/server/documents/reconcile")
  const result = await reindexAll()
  console.log(JSON.stringify({ ok: true, ...result }, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
