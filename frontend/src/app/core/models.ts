export interface ClassInfo {
  name: string;
  iri: string;
  instanceCount: number;
  superClasses: string[];
  subClasses: string[];
}

export interface OntologySummary {
  ontologyIri: string;
  file: string;
  classCount: number;
  objectPropertyCount: number;
  dataPropertyCount: number;
  individualCount: number;
  axiomCount: number;
  lastSaved: string;
  classes: ClassInfo[];
}

export interface PropertyInfo {
  name: string;
  iri: string;
  kind: 'object' | 'data';
  domains: string[];
  ranges: string[];
  superProperties: string[];
  inverses: string[];
}

export interface ClassSchema {
  name: string;
  dataProperties: PropertyInfo[];
  objectProperties: PropertyInfo[];
}

export interface IndividualRef {
  name: string;
  label: string;
  classes: string[];
}

export interface IncomingRef {
  property: string;
  source: IndividualRef;
}

export interface IndividualDetail {
  name: string;
  iri: string;
  label: string;
  classes: string[];
  dataProperties: Record<string, string[]>;
  objectProperties: Record<string, IndividualRef[]>;
  incoming: IncomingRef[];
}

export interface IndividualInput {
  name: string;
  classes: string[];
  dataProperties: Record<string, string[]>;
  objectProperties: Record<string, string[]>;
}

export interface PageResult<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface SparqlValue {
  type: 'uri' | 'literal' | 'bnode';
  value: string;
  shortName?: string;
  datatype?: string;
  lang?: string;
}

export interface SparqlResult {
  type: 'SELECT' | 'ASK';
  variables: string[];
  rows: Record<string, SparqlValue>[];
  booleanResult?: boolean;
  elapsedMs: number;
  truncated: boolean;
}
