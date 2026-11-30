import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, errorMessage } from '../core/api.service';
import { IndividualRef, PageResult } from '../core/models';
import { classIcon, classLabel } from '../core/labels';

@Component({
  selector: 'app-individual-list',
  imports: [RouterLink, FormsModule, DecimalPipe],
  template: `
    <div class="page-head">
      <h1>
        @if (cls()) { {{ icon(cls()!) }} {{ label(cls()!) }} <small class="muted">({{ cls() }})</small> }
        @else { 🔎 Recherche dans toute l'ontologie }
      </h1>
      @if (cls()) { <a class="btn primary" [routerLink]="['/classes', cls(), 'new']">＋ Nouveau</a> }
    </div>

    <div class="toolbar">
      <input type="search" [ngModel]="text()" (ngModelChange)="onSearch($event)"
             placeholder="Filtrer par nom ou libellé…" autofocus />
      @if (result(); as r) { <span class="muted">{{ r.totalElements | number }} résultat(s)</span> }
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (result(); as r) {
      <table class="table">
        <thead><tr><th>Libellé</th><th>Identifiant</th>@if (!cls()) {<th>Classe(s)</th>}</tr></thead>
        <tbody>
          @for (i of r.content; track i.name) {
            <tr (click)="open(i)" class="clickable">
              <td><a [routerLink]="['/individuals', i.name]">{{ i.label }}</a></td>
              <td><code>{{ i.name }}</code></td>
              @if (!cls()) { <td>{{ classNames(i) }}</td> }
            </tr>
          } @empty {
            <tr><td colspan="3" class="muted">Aucun individu.</td></tr>
          }
        </tbody>
      </table>
      @if (r.totalPages > 1) {
        <div class="pager">
          <button class="btn" [disabled]="r.page === 0" (click)="go(0)">«</button>
          <button class="btn" [disabled]="r.page === 0" (click)="go(r.page - 1)">‹ Préc.</button>
          <span>Page {{ r.page + 1 }} / {{ r.totalPages }}</span>
          <button class="btn" [disabled]="r.page + 1 >= r.totalPages" (click)="go(r.page + 1)">Suiv. ›</button>
          <button class="btn" [disabled]="r.page + 1 >= r.totalPages" (click)="go(r.totalPages - 1)">»</button>
        </div>
      }
    }
  `,
})
export class IndividualListPage {
  private api = inject(ApiService);
  private router = inject(Router);

  /** Paramètres de route (withComponentInputBinding) */
  readonly cls = input<string | undefined>();
  readonly q = input<string | undefined>();

  protected text = signal('');
  protected page = signal(0);
  protected result = signal<PageResult<IndividualRef> | null>(null);
  protected error = signal('');
  protected label = classLabel;
  protected icon = classIcon;
  private search$ = new Subject<string>();

  constructor() {
    // Changement de classe ou de recherche globale -> on repart de la page 0
    effect(() => {
      const c = this.cls();
      const q = this.q() ?? '';
      untracked(() => {
        this.text.set(q);
        this.page.set(0);
        this.load(c, q, 0);
      });
    });
    this.search$.pipe(debounceTime(250), takeUntilDestroyed()).subscribe((t) => {
      this.page.set(0);
      this.load(this.cls(), t, 0);
    });
  }

  onSearch(t: string): void {
    this.text.set(t);
    this.search$.next(t);
  }

  go(p: number): void {
    this.page.set(p);
    this.load(this.cls(), this.text(), p);
  }

  open(i: IndividualRef): void {
    this.router.navigate(['/individuals', i.name]);
  }

  classNames(i: IndividualRef): string {
    return i.classes.map(classLabel).join(', ');
  }

  private load(cls: string | undefined, q: string, page: number): void {
    this.error.set('');
    this.api.individuals(cls ?? null, q, page, 25).subscribe({
      next: (r) => this.result.set(r),
      error: (e) => { this.result.set(null); this.error.set(errorMessage(e)); },
    });
  }
}
