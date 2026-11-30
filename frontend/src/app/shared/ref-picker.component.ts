import { Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../core/api.service';
import { IndividualRef } from '../core/models';

/** Sélection multiple d'individus (valeurs d'une relation), avec recherche dans la classe cible. */
@Component({
  selector: 'app-ref-picker',
  imports: [FormsModule],
  template: `
    <div class="chips">
      @for (r of value(); track r.name) {
        <span class="chip">{{ r.label }} <button type="button" (click)="remove(r)" title="Retirer">×</button></span>
      }
    </div>
    <div class="picker">
      <input type="search" [ngModel]="text()" (ngModelChange)="onType($event)" (focus)="onType(text())"
             [placeholder]="'Ajouter ' + (rangeClass() ? '(' + rangeClass() + ')' : '') + '…'" />
      @if (open() && options().length) {
        <ul class="options">
          @for (o of options(); track o.name) {
            <li (mousedown)="add(o)">{{ o.label }} <small class="muted">{{ o.name }}</small></li>
          }
        </ul>
      }
    </div>
  `,
  host: { '(focusout)': 'close()' },
})
export class RefPickerComponent {
  private api = inject(ApiService);
  readonly rangeClass = input<string | null>(null);
  readonly value = model<IndividualRef[]>([]);
  protected text = signal('');
  protected options = signal<IndividualRef[]>([]);
  protected open = signal(false);
  private typed$ = new Subject<string>();

  constructor() {
    this.typed$.pipe(
      debounceTime(200),
      switchMap((t) => this.api.individuals(this.rangeClass(), t, 0, 15)),
      takeUntilDestroyed(),
    ).subscribe((r) => {
      const taken = new Set(this.value().map((v) => v.name));
      this.options.set(r.content.filter((o) => !taken.has(o.name)));
      this.open.set(true);
    });
  }

  onType(t: string): void {
    this.text.set(t);
    this.typed$.next(t);
  }

  add(o: IndividualRef): void {
    this.value.update((v) => [...v, o]);
    this.text.set('');
    this.open.set(false);
  }

  remove(r: IndividualRef): void {
    this.value.update((v) => v.filter((x) => x.name !== r.name));
  }

  close(): void {
    setTimeout(() => this.open.set(false), 150);
  }
}
