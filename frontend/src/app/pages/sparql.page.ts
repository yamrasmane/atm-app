import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../core/api.service';
import { SparqlResult } from '../core/models';

const EXAMPLES: { title: string; query: string }[] = [
  {
    title: 'Plantes et leur famille',
    query: `SELECT ?plante ?nom ?famille WHERE {
  ?plante a :Plant ;
          :plantBotanicalName ?nom ;
          :hasSpecies ?espece .
  OPTIONAL { ?espece :hasFamily ?f . ?f :familyName ?famille }
}
ORDER BY ?nom
LIMIT 100`,
  },
  {
    title: 'Plantes indiquées pour une maladie',
    query: `SELECT ?nom ?maladie WHERE {
  ?plante :hasPlantTherapeuticIndication ?ind ;
          :plantBotanicalName ?nom .
  ?ind :diseaseName ?maladie .
  FILTER(CONTAINS(LCASE(?maladie), "diab"))
}
ORDER BY ?nom`,
  },
  {
    title: "Nombre d'individus par classe",
    query: `SELECT ?classe (COUNT(?x) AS ?total) WHERE {
  ?x a ?classe .
  ?classe a owl:Class .
}
GROUP BY ?classe
ORDER BY DESC(?total)`,
  },
  {
    title: 'Formules et leurs ingrédients',
    query: `SELECT ?code ?ingredient ?quantite WHERE {
  ?f a :Formulas ;
     :formulasCode ?code ;
     :hasIngredient ?i .
  ?i :ingredientName ?ingredient .
  OPTIONAL { ?i :ingredientQuantity ?quantite }
}
ORDER BY ?code`,
  },
  {
    title: 'Constituants chimiques les plus fréquents',
    query: `SELECT ?constituant (COUNT(?p) AS ?plantes) WHERE {
  ?p :hasChemicalConstituent ?c .
  ?c :chemicalConstituentName ?constituant .
}
GROUP BY ?constituant
ORDER BY DESC(?plantes)
LIMIT 30`,
  },
];

@Component({
  selector: 'app-sparql',
  imports: [FormsModule, RouterLink],
  template: `
    <h1>Requêtes SPARQL</h1>
    <p class="muted">Lecture seule (SELECT / ASK). Les préfixes <code>:</code>, <code>rdf:</code>, <code>rdfs:</code>,
      <code>owl:</code> et <code>xsd:</code> sont ajoutés automatiquement.</p>
    <div class="examples">
      @for (e of examples; track e.title) {
        <button class="btn small" (click)="query = e.query">{{ e.title }}</button>
      }
    </div>
    <textarea class="code" [(ngModel)]="query" rows="12" spellcheck="false" (keydown.control.enter)="run()"></textarea>
    <div class="actions">
      <button class="btn primary" (click)="run()" [disabled]="running()">▶ Exécuter <small>(Ctrl+Entrée)</small></button>
      @if (result(); as r) {
        <span class="muted">
          @if (r.type === 'SELECT') { {{ r.rows.length }} ligne(s) } en {{ r.elapsedMs }} ms
          @if (r.truncated) { · résultat tronqué }
        </span>
        @if (r.type === 'SELECT' && r.rows.length) { <button class="btn small" (click)="downloadCsv(r)">⬇ CSV</button> }
      }
    </div>
    @if (error()) { <pre class="alert error">{{ error() }}</pre> }
    @if (result(); as r) {
      @if (r.type === 'ASK') {
        <div class="alert">Réponse : <b>{{ r.booleanResult ? 'VRAI' : 'FAUX' }}</b></div>
      } @else {
        <div class="table-wrap">
          <table class="table compact">
            <thead><tr>@for (v of r.variables; track v) { <th>?{{ v }}</th> }</tr></thead>
            <tbody>
              @for (row of r.rows; track $index) {
                <tr>
                  @for (v of r.variables; track v) {
                    <td>
                      @if (row[v]; as cell) {
                        @if (cell.shortName) { <a [routerLink]="['/individuals', cell.shortName]">:{{ cell.shortName }}</a> }
                        @else { {{ cell.value }} }
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    }
  `,
})
export class SparqlPage {
  private api = inject(ApiService);
  protected examples = EXAMPLES;
  protected query = EXAMPLES[0].query;
  protected result = signal<SparqlResult | null>(null);
  protected error = signal('');
  protected running = signal(false);

  run(): void {
    this.running.set(true);
    this.error.set('');
    this.api.sparql(this.query).subscribe({
      next: (r) => { this.result.set(r); this.running.set(false); },
      error: (e) => { this.result.set(null); this.error.set(errorMessage(e)); this.running.set(false); },
    });
  }

  downloadCsv(r: SparqlResult): void {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [r.variables.map(esc).join(',')];
    r.rows.forEach((row) => lines.push(r.variables.map((v) => esc(row[v]?.value ?? '')).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'resultats-sparql.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
