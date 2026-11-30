import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ApiService } from './core/api.service';
import { classIcon, classLabel } from './core/labels';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  template: `
    <header class="topbar">
      <a routerLink="/" class="brand">🌿 <strong>ATM</strong> <span>Médecine traditionnelle africaine</span></a>
      <form class="global-search" (ngSubmit)="search()">
        <input type="search" name="q" [(ngModel)]="query" placeholder="Rechercher une plante, une maladie, un constituant…" />
      </form>
      <nav>
        <a routerLink="/sparql" routerLinkActive="active">SPARQL</a>
        <a routerLink="/schema" routerLinkActive="active">Schéma</a>
        <a [href]="api.exportUrl()" download>⬇ Exporter l'OWL</a>
      </nav>
    </header>
    <div class="layout">
      <aside class="sidebar">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" class="side-link">🏠 Tableau de bord</a>
        <h3>Classes</h3>
        @for (c of api.classes(); track c.name) {
          <a [routerLink]="['/classes', c.name]" routerLinkActive="active" class="side-link">
            <span>{{ icon(c.name) }} {{ label(c.name) }}</span>
            <span class="badge">{{ c.instanceCount }}</span>
          </a>
        }
      </aside>
      <main class="content">
        <router-outlet />
      </main>
    </div>
  `,
})
export class App implements OnInit {
  protected api = inject(ApiService);
  private router = inject(Router);
  protected query = '';
  protected label = classLabel;
  protected icon = classIcon;

  ngOnInit(): void {
    this.api.refreshClasses();
  }

  search(): void {
    this.router.navigate(['/search'], { queryParams: { q: this.query } });
  }
}
