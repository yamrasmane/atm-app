import { Component, effect, inject, input, signal } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../core/api.service';
import { IndividualDetail } from '../core/models';
import { classIcon, classLabel, humanize } from '../core/labels';

@Component({
  selector: 'app-individual-detail',
  imports: [RouterLink, KeyValuePipe],
  template: `
    @if (error()) { <div class="alert error">{{ error() }}</div> }
    @if (ind(); as d) {
      <div class="page-head">
        <div>
          <div class="crumbs">
            @for (c of d.classes; track c) { <a [routerLink]="['/classes', c]">{{ icon(c) }} {{ label(c) }}</a> }
          </div>
          <h1>{{ d.label }}</h1>
          <code class="muted">{{ d.iri }}</code>
        </div>
        <div class="actions">
          <a class="btn" [routerLink]="['/individuals', d.name, 'edit']">✏️ Modifier</a>
          <button class="btn danger" (click)="remove(d)">🗑 Supprimer</button>
        </div>
      </div>

      <section class="panel">
        <h2>Attributs</h2>
        @for (p of d.dataProperties | keyvalue; track p.key) {
          <div class="field">
            <div class="field-label" [title]="p.key">{{ humanize(p.key) }}</div>
            <div class="field-values">
              @for (v of p.value; track $index) { <p class="value">{{ v }}</p> }
            </div>
          </div>
        } @empty { <p class="muted">Aucun attribut.</p> }
      </section>

      <section class="panel">
        <h2>Relations</h2>
        @for (p of d.objectProperties | keyvalue; track p.key) {
          <div class="field">
            <div class="field-label" [title]="p.key">{{ humanize(p.key) }} <span class="badge">{{ p.value.length }}</span></div>
            <div class="field-values chips">
              @for (r of p.value; track r.name) {
                <a class="chip" [routerLink]="['/individuals', r.name]" [title]="r.name">{{ r.label }}</a>
              }
            </div>
          </div>
        } @empty { <p class="muted">Aucune relation sortante.</p> }
      </section>

      <section class="panel">
        <h2>Référencé par <span class="badge">{{ d.incoming.length }}</span></h2>
        @if (d.incoming.length) {
          <table class="table compact">
            <thead><tr><th>Source</th><th>Relation</th><th>Classe</th></tr></thead>
            <tbody>
              @for (r of d.incoming; track $index) {
                <tr>
                  <td><a [routerLink]="['/individuals', r.source.name]">{{ r.source.label }}</a></td>
                  <td><code>{{ r.property }}</code></td>
                  <td>{{ classes(r.source.classes) }}</td>
                </tr>
              }
            </tbody>
          </table>
        } @else { <p class="muted">Aucun individu ne pointe vers celui-ci.</p> }
      </section>
    }
  `,
})
export class IndividualDetailPage {
  private api = inject(ApiService);
  private router = inject(Router);
  readonly name = input.required<string>();
  protected ind = signal<IndividualDetail | null>(null);
  protected error = signal('');
  protected label = classLabel;
  protected icon = classIcon;
  protected humanize = humanize;

  constructor() {
    effect(() => {
      const n = this.name();
      this.error.set('');
      this.api.individual(n).subscribe({
        next: (d) => this.ind.set(d),
        error: (e) => { this.ind.set(null); this.error.set(errorMessage(e)); },
      });
    });
  }

  classes(c: string[]): string {
    return c.map(classLabel).join(', ');
  }

  remove(d: IndividualDetail): void {
    const msg = `Supprimer « ${d.label} » ?\n\nL'individu et toutes les relations qui le mentionnent `
      + `(${d.incoming.length} lien(s) entrant(s)) seront retirés du fichier OWL.`;
    if (!confirm(msg)) return;
    this.api.delete(d.name).subscribe({
      next: () => this.router.navigate(d.classes.length ? ['/classes', d.classes[0]] : ['/']),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
