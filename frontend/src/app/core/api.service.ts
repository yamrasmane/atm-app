import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import {
  ClassInfo, ClassSchema, IndividualDetail, IndividualInput, IndividualRef,
  OntologySummary, PageResult, PropertyInfo, SparqlResult,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = '/api';

  /** Liste des classes partagée (menu latéral), rafraîchie après chaque modification. */
  readonly classes = signal<ClassInfo[]>([]);

  refreshClasses(): void {
    this.http.get<ClassInfo[]>(`${this.base}/classes`).subscribe((c) => this.classes.set(c));
  }

  summary(): Observable<OntologySummary> {
    return this.http.get<OntologySummary>(`${this.base}/ontology`);
  }

  schema(cls: string): Observable<ClassSchema> {
    return this.http.get<ClassSchema>(`${this.base}/classes/${encodeURIComponent(cls)}/schema`);
  }

  properties(): Observable<PropertyInfo[]> {
    return this.http.get<PropertyInfo[]>(`${this.base}/properties`);
  }

  individuals(cls: string | null, q: string, page = 0, size = 25): Observable<PageResult<IndividualRef>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (cls) params = params.set('class', cls);
    if (q) params = params.set('q', q);
    return this.http.get<PageResult<IndividualRef>>(`${this.base}/individuals`, { params });
  }

  individual(name: string): Observable<IndividualDetail> {
    return this.http.get<IndividualDetail>(`${this.base}/individuals/${encodeURIComponent(name)}`);
  }

  create(input: IndividualInput): Observable<IndividualDetail> {
    return this.http.post<IndividualDetail>(`${this.base}/individuals`, input)
      .pipe(tap(() => this.refreshClasses()));
  }

  update(name: string, input: IndividualInput): Observable<IndividualDetail> {
    return this.http.put<IndividualDetail>(`${this.base}/individuals/${encodeURIComponent(name)}`, input)
      .pipe(tap(() => this.refreshClasses()));
  }

  delete(name: string): Observable<{ deleted: string; removedAxioms: number }> {
    return this.http.delete<{ deleted: string; removedAxioms: number }>(`${this.base}/individuals/${encodeURIComponent(name)}`)
      .pipe(tap(() => this.refreshClasses()));
  }

  sparql(query: string): Observable<SparqlResult> {
    return this.http.post<SparqlResult>(`${this.base}/sparql`, { query });
  }

  exportUrl(): string {
    return `${this.base}/ontology/export`;
  }
}

/** Message d'erreur lisible à partir d'une réponse de l'API. */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return "Le serveur Spring Boot est injoignable (port 8080).";
    return err.error?.message ?? `${err.status} ${err.statusText}`;
  }
  return String(err);
}
