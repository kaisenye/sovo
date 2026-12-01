/**
 * SQL for the names and addresses in a JSON address column (`to_addrs`,
 * `cc_addrs`: `[{address, name}]`) as plain words, "Bob bob@x.io Ann ann@y.io".
 * The JSON keys never reach the text, so `name` or `address` match nothing.
 * Bad JSON reads as no addresses; a bare string entry is kept as is.
 */
export function addressTextSql(col: string): string {
  return `COALESCE((SELECT group_concat(CASE WHEN j.type = 'object'
      THEN COALESCE(json_extract(j.value, '$.name'), '') || ' ' || COALESCE(json_extract(j.value, '$.address'), '')
      ELSE j.value END, ' ')
    FROM json_each(CASE WHEN json_valid(${col}) THEN ${col} ELSE '[]' END) j), '')`
}

/** Every recipient of a message row (`alias` is `new`, `old` or a table alias). */
export function recipientsTextSql(alias: string): string {
  return `${addressTextSql(`${alias}.to_addrs`)} || ' ' || ${addressTextSql(`${alias}.cc_addrs`)}`
}
