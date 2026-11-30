import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { ApiService, errorMessage } from '../core/api.service';
import { ClassSchema, IndividualDetail, IndividualInput, IndividualRef, PropertyInfo } from '../core/models';
import { classLabel, humanize } from '../core/labels';
import { RefPickerComponent } from '../shared/ref-picker.component';

interface DataField { prop: PropertyInfo; values: string[]; }
interface ObjectField { prop: PropertyInfo; values: IndividualRef[]; }

/** Création (route classes/:cls/new) ou modification (route individuals/:name/edit) d'un individu. */
@Component({
  selector: 'app-individual-form',
  imports: [FormsModule, RouterLink, RefPickerComponent],
  template: `
    <div class="page-head">
      <h1>{{ editing() ? 'Modifier' : 'Nouvel individu' }} · {{ classLabel(mainClass()) }}</h1>
    </div>
    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (ready()) {
      <form (ngSubmit)="submit()" class="panel form">
        <label class="form-row">
          <span>Identifiant (fragment d'IRI)</span>
          <input name="indName" [(ngModel)]="indName" [disabled]="editing()" required
                 pattern="[A-Za-zÀ-ÿ0-9_.\\-]+" placeholder="ex. Moringa_oleifera" />
          @if (!editing()) { <small class="muted">Lettres, chiffres, _ - . ; sera &lt;{{ namespacePreview }}{{ indName || '…' }}&gt;</small> }
        </label>

        <h2>Attributs</h2>
        @for (f of dataFields(); track f.prop.name) {
          <div class="form-row">
            <span [title]="f.prop.name">{{ humanize(f.prop.name) }} <small class="muted">{{ f.prop.ranges.join(', ') }}</small></span>
            @for (v of f.values; track $index; let i = $index) {
              <div class="value-row">
                <textarea [name]="f.prop.name + '_' + i" [(ngModel)]="f.values[i]" rows="{{ rows(v) }}"></textarea>
                <button type="button" class="btn small" (click)="f.values.splice(i, 1)" title="Retirer">×</button>
              </div>
            }
            <button type="button" class="btn small" (click)="f.values.push('')">＋ valeur</button>
          </div>
        } @empty { <p class="muted">Aucun attribut défini pour cette classe.</p> }

        <h2>Relations</h2>
        @for (f of objectFields(); track f.prop.name) {
          <div class="form-row">
            <span [title]="f.prop.name">{{ humanize(f.prop.name) }}
              @if (f.prop.ranges.length) { <small class="muted">→ {{ f.prop.ranges.join(', ') }}</small> }
            </span>
            <app-ref-picker [rangeClass]="f.prop.ranges.length ? f.prop.ranges[0] : null" [(value)]="f.values" />
          </div>
        } @empty { <p class="muted">Aucune relation définie pour cette classe.</p> }

        <div class="actions">
          <button class="btn primary" type="submit" [disabled]="saving() || !indName">💾 Enregistrer dans le fichier OWL</button>
          <a class="btn" [routerLink]="cancelLink()">Annuler</a>
        </div>
      </form>
    } @else if (!error()) { <p class="muted">Chargement…</p> }
  `,
})
export class IndividualFormPage {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly cls = input<string | undefined>();   // mode création
  readonly name = input<string | undefined>();  // mode édition

  protected editing = computed(() => !!this.name());
  protected mainClass = signal('');
  protected classes = signal<string[]>([]);
  protected dataFields = signal<DataField[]>([]);
  protected objectFields = signal<ObjectField[]>([]);
  protected ready = signal(false);
  protected saving = signal(false);
  protected error = signal('');
  protected indName = '';
  protected namespacePreview = 'http://www.icare4africa.org/tm-model#';
  protected classLabel = classLabel;
  protected humanize = humanize;

  constructor() {
    effect(() => {
      const name = this.name();
      const cls = this.cls();
      this.ready.set(false);
      const existing$: Observable<IndividualDetail | null> = name ? this.api.individual(name) : of(null);
      existing$.pipe(
        switchMap((ind) => {
          const classes = ind ? ind.classes : [cls!];
          return forkJoin(classes.map((c) => this.api.schema(c)))
            .pipe(map((schemas) => ({ ind, classes, schemas })));
        }),
      ).subscribe({
        next: ({ ind, classes, schemas }) => this.init(ind, classes, schemas),
        error: (e) => this.error.set(errorMessage(e)),
      });
    });
  }

  private init(ind: IndividualDetail | null, classes: string[], schemas: ClassSchema[]): void {
    this.indName = ind?.name ?? '';
    this.classes.set(classes);
    this.mainClass.set(classes[0] ?? '');
    const dps = new Map<string, PropertyInfo>();
    const ops = new Map<string, PropertyInfo>();
    schemas.forEach((s) => {
      s.dataProperties.forEach((p) => dps.set(p.name, p));
      s.objectProperties.forEach((p) => ops.set(p.name, p));
    });
    // Propriétés présentes sur l'individu mais absentes du schéma : on les garde
    Object.keys(ind?.dataProperties ?? {}).forEach((k) => dps.has(k) || dps.set(k, stubProp(k, 'data')));
    Object.keys(ind?.objectProperties ?? {}).forEach((k) => ops.has(k) || ops.set(k, stubProp(k, 'object')));

    this.dataFields.set([...dps.values()].map((p) => ({
      prop: p, values: [...(ind?.dataProperties[p.name] ?? [''])],
    })));
    this.objectFields.set([...ops.values()].map((p) => ({
      prop: p, values: [...(ind?.objectProperties[p.name] ?? [])],
    })));
    this.ready.set(true);
  }

  rows(v: string): number {
    return Math.min(8, Math.max(1, Math.ceil((v?.length ?? 0) / 90)));
  }

  cancelLink(): unknown[] {
    return this.editing() ? ['/individuals', this.name()] : ['/classes', this.cls()];
  }

  submit(): void {
    const input: IndividualInput = {
      name: this.indName.trim(),
      classes: this.classes(),
      dataProperties: Object.fromEntries(this.dataFields()
        .map((f) => [f.prop.name, f.values.map((v) => v.trim()).filter((v) => v)])
        .filter(([, v]) => (v as string[]).length)),
      objectProperties: Object.fromEntries(this.objectFields()
        .map((f) => [f.prop.name, f.values.map((r) => r.name)])
        .filter(([, v]) => (v as string[]).length)),
    };
    this.saving.set(true);
    this.error.set('');
    const req$ = this.editing() ? this.api.update(this.name()!, input) : this.api.create(input);
    req$.subscribe({
      next: (d) => this.router.navigate(['/individuals', d.name]),
      error: (e) => { this.saving.set(false); this.error.set(errorMessage(e)); },
    });
  }
}

function stubProp(name: string, kind: 'data' | 'object'): PropertyInfo {
  return { name, iri: '', kind, domains: [], ranges: [], superProperties: [], inverses: [] };
}
