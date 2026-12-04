import type { Call } from '@/model'

type SchemaLineRef = Extract<Call['from'], { kind: 'schema-line' }>
type PcrLineRef = Extract<Call['from'], { kind: 'pcr-line' }>

/** A Schemazeile across prints of its schema: schema name and line number. */
export const schemaLineKey = (line: { readonly schema: string; readonly lineNo: string }) =>
  `${line.schema}:${line.lineNo}`

/** Schema → Schema (`COPY`): a schema line calling a schema. */
export const isSchemaToSchema = (call: Call): call is Call & { readonly from: SchemaLineRef } =>
  call.from.kind === 'schema-line' && call.to.kind === 'schema'

/** PCR → PCR (`PCY`/`GCY`): a PCR line calling a PCR. */
export const isPcrToPcr = (call: Call): call is Call & { readonly from: PcrLineRef } =>
  call.from.kind === 'pcr-line' && call.to.kind === 'pcr'
