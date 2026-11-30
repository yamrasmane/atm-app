import { Component, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../core/api.service';
import { OntologySummary } from '../core/models';
import { classIcon, classLabel } from '../core/labels';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DecimalPipe, DatePipe],
  template: `
    <h1>Tableau de bord</h1>
    @if (error()) { <div class="alert error">{{ error() }}</div> }
    @if (summary(); as s) {
      <p class="muted">Ontologie <code>{{ s.ontologyIri }}</code><br />
        Fichier : <code>{{ s.file }}</code> · dernière écriture : {{ s.lastSaved | date: 'medium' }}</p>
      <div class="stats">
        <div class="stat"><b>{{ s.individualCount | number }}</b><span>individus</span></div>
        <div class="stat"><b>{{ s.classCount }}</b><span>classes</span></div>
        <div class="stat"><b>{{ s.objectPropertyCount }}</b><span>relations</span></div>
        <div class="stat"><b>{{ s.dataPropertyCount }}</b><span>attributs</span></div>
        <div class="stat"><b>{{ s.axiomCount | number }}</b><span>axiomes</span></div>
      </div>
      <h2>Classes</h2>
      <div class="cards">
        @for (c of s.classes; track c.name) {
          <a class="card" [routerLink]="['/classes', c.name]">
            <div class="card-icon">{{ icon(c.name) }}</div>
            <div class="card-title">{{ label(c.name) }}</div>
            <div class="muted small">{{ c.name }}</div>
            <div class="card-count">{{ c.instanceCount | number }}</div>
          </a>
        }
      </div>
    } @else if (!error()) {
      <p class="muted">Chargement de l'ontologie…</p>
    }
  `,
})
export class DashboardPage {
  private api = inject(ApiService);
  protected summary = signal<OntologySummary | null>(null);
  protected error = signal('');
  protected label = classLabel;
  protected icon = classIcon;

  constructor() {
    this.api.summary().subscribe({
      next: (s) => this.summary.set(s),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
