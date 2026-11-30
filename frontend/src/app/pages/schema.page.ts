import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../core/api.service';
import { PropertyInfo } from '../core/models';

@Component({
  selector: 'app-schema',
  imports: [RouterLink],
  template: `
    <h1>Schéma de l'ontologie</h1>
    @if (error()) { <div class="alert error">{{ error() }}</div> }
    <h2>Relations (object properties) <span class="badge">{{ objects().length }}</span></h2>
    <table class="table compact">
      <thead><tr><th>Propriété</th><th>Domaine</th><th>Portée</th><th>Sous-propriété de</th><th>Inverse</th></tr></thead>
      <tbody>
        @for (p of objects(); track p.name) {
          <tr>
            <td><code>{{ p.name }}</code></td>
            <td>@for (d of p.domains; track d) { <a [routerLink]="['/classes', d]">{{ d }}</a> }</td>
            <td>@for (d of p.ranges; track d) { <a [routerLink]="['/classes', d]">{{ d }}</a> }</td>
            <td>{{ p.superProperties.join(', ') }}</td>
            <td>{{ p.inverses.join(', ') }}</td>
          </tr>
        }
      </tbody>
    </table>
    <h2>Attributs (data properties) <span class="badge">{{ datas().length }}</span></h2>
    <table class="table compact">
      <thead><tr><th>Propriété</th><th>Domaine</th><th>Type</th></tr></thead>
      <tbody>
        @for (p of datas(); track p.name) {
          <tr>
            <td><code>{{ p.name }}</code></td>
            <td>@for (d of p.domains; track d) { <a [routerLink]="['/classes', d]">{{ d }}</a> }</td>
            <td>{{ p.ranges.join(', ') }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class SchemaPage {
  private api = inject(ApiService);
  private props = signal<PropertyInfo[]>([]);
  protected error = signal('');
  protected objects = computed(() => this.props().filter((p) => p.kind === 'object'));
  protected datas = computed(() => this.props().filter((p) => p.kind === 'data'));

  constructor() {
    this.api.properties().subscribe({
      next: (p) => this.props.set(p),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
