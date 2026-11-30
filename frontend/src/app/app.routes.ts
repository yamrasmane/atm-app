import { Routes } from '@angular/router';
import { DashboardPage } from './pages/dashboard.page';
import { IndividualListPage } from './pages/individual-list.page';
import { IndividualDetailPage } from './pages/individual-detail.page';
import { IndividualFormPage } from './pages/individual-form.page';
import { SparqlPage } from './pages/sparql.page';
import { SchemaPage } from './pages/schema.page';

export const routes: Routes = [
  { path: '', component: DashboardPage, title: 'Tableau de bord' },
  { path: 'classes/:cls', component: IndividualListPage, title: 'Individus' },
  { path: 'classes/:cls/new', component: IndividualFormPage, title: 'Nouvel individu' },
  { path: 'search', component: IndividualListPage, title: 'Recherche' },
  { path: 'individuals/:name', component: IndividualDetailPage, title: 'Fiche' },
  { path: 'individuals/:name/edit', component: IndividualFormPage, title: 'Modifier' },
  { path: 'sparql', component: SparqlPage, title: 'SPARQL' },
  { path: 'schema', component: SchemaPage, title: 'Schéma' },
  { path: '**', redirectTo: '' },
];
