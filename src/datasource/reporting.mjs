// Metadata and execution are scoped to a single authenticated source.
// Drivers are supplied by the web server, never selected by request data.
export function approvedTarget(config, targets) {
  const {host, port, database, user, password} = config;
  if (![host, database, user, password].every(v => typeof v === "string" && v.length)
      || !Number.isInteger(port) || port < 1 || port > 65535
      || !targets?.split(",").includes(host + ":" + port + "/" + database + "/" + user)
      || !/^[a-zA-Z0-9.-]+$/.test(host)
      || ![database, user].every(v => /^[\w-]+$/.test(v))) throw Error();
  return {host, port, database, user, password};
}

export async function mysqlSource(config, fn, driver) {
  const target = approvedTarget(config, process.env.MYSQL_TARGETS);
  const db = await driver.createConnection({
    ...target, connectTimeout: 5000, multipleStatements: false,
    ssl: ["localhost", "127.0.0.1"].includes(target.host)
      ? undefined : {rejectUnauthorized: true, verifyIdentity: true},
  });
  try {
    await db.query("SET SESSION sql_mode = 'ANSI_QUOTES,NO_BACKSLASH_ESCAPES,ONLY_FULL_GROUP_BY'");
    await db.query("SET SESSION MAX_EXECUTION_TIME=5000");
    const [columns] = await db.query(
      "SELECT TABLE_NAME AS name, COLUMN_NAME AS field, DATA_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION LIMIT 5001"
    );
    if (!columns.length || columns.length > 5000) throw Error();
    const tables = new Map();
    for (const {name, field, type} of columns) {
      if (!tables.has(name)) tables.set(name, {name, cols: []});
      tables.get(name).cols.push(field + " " + type);
    }
    return await fn([...tables.values()], async sql => {
      await db.query("START TRANSACTION READ ONLY");
      try {
        const [rows] = await db.execute("SELECT * FROM (" + sql + ") AS report LIMIT 201");
        return rows;
      } finally {
        await db.rollback();
      }
    }, "MySQL");
  } finally {
    await db.end();
  }
}

export async function bigQuerySource(config, fn, BigQuery) {
  const {project, dataset, email, privateKey} = config;
  if (![project, dataset, email, privateKey].every(v => typeof v === "string" && v.length)
    || !/^[a-z0-9-]+$/.test(project) || !/^\w+$/.test(dataset)
    || !/^[\w.-]+@[\w.-]+\.gserviceaccount\.com$/.test(email)
    || !privateKey.startsWith("-----BEGIN PRIVATE KEY-----")
    || !process.env.BQ_TARGETS?.split(",").includes(project + "/" + dataset + "/" + email))
    throw Error();
  const db = new BigQuery({
    projectId: project,
    credentials: {client_email: email, private_key: privateKey},
  });
  const options = {
    defaultDataset: {projectId: project, datasetId: dataset},
    useLegacySql: false, maximumBytesBilled: "100000000", jobTimeoutMs: 10000,
  };
  const [columns] = await db.query({...options,
    query: "SELECT table_name, column_name, data_type FROM `" + project + "." + dataset +
      ".INFORMATION_SCHEMA.COLUMNS` ORDER BY table_name, ordinal_position LIMIT 5001"});
  if (!columns.length || columns.length > 5000) throw Error();
  const tables = new Map();
  for (const {table_name: name, column_name, data_type} of columns) {
    if (!tables.has(name)) tables.set(name, {name, cols: []});
    tables.get(name).cols.push(column_name + " " + data_type);
  }
  return fn([...tables.values()], async sql => {
    // Only support simple portable SQL. GoogleSQL uses different quoting rules.
    if (/["`\\]|''/.test(sql)) throw Error();
    const [rows] = await db.query({...options, query: "SELECT * FROM (" + sql + ") AS report LIMIT 201"});
    return rows;
  }, "BigQuery");
}
