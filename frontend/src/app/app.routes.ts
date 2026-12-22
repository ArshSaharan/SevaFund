import { Routes } from '@angular/router';
import { adminGuard } from './guards/admin.guard';

export const routes: Routes = [
  {
    path: '',
    title: 'SevaFund: medical and community fundraising in India',
    loadComponent: () => import('./pages/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'campaigns',
    title: 'Fundraisers · SevaFund',
    loadComponent: () => import('./pages/campaign-list/campaign-list.component').then((m) => m.CampaignListComponent),
  },
  {
    path: 'campaigns/:id',
    title: 'Fundraiser · SevaFund',
    loadComponent: () => import('./pages/campaign-detail/campaign-detail.component').then((m) => m.CampaignDetailComponent),
  },
  {
    path: 'how-it-works',
    title: 'How it works and what it costs · SevaFund',
    loadComponent: () => import('./pages/how-it-works/how-it-works.component').then((m) => m.HowItWorksComponent),
  },
  {
    path: 'trust',
    title: 'How we check fundraisers · SevaFund',
    loadComponent: () => import('./pages/trust/trust.component').then((m) => m.TrustComponent),
  },
  {
    path: 'about',
    title: 'About · SevaFund',
    loadComponent: () => import('./pages/about/about.component').then((m) => m.AboutComponent),
  },
  {
    path: 'privacy',
    title: 'Privacy · SevaFund',
    loadComponent: () => import('./pages/privacy/privacy.component').then((m) => m.PrivacyComponent),
  },
  {
    path: 'create',
    title: 'Start a fundraiser · SevaFund',
    loadComponent: () => import('./pages/create-campaign/create-campaign.component').then((m) => m.CreateCampaignComponent),
  },
  {
    // Moderators only. For anyone else the guard makes this route not match, and the next one, at the same address,
    // asks them to sign in. The API checks the role again on every request: this only decides what to show.
    path: 'admin',
    title: 'Moderation · SevaFund',
    canMatch: [adminGuard],
    loadComponent: () => import('./pages/admin/admin.component').then((m) => m.AdminComponent),
  },
  {
    path: 'admin',
    title: 'Moderation · SevaFund',
    loadComponent: () => import('./pages/admin-sign-in/admin-sign-in.component').then((m) => m.AdminSignInComponent),
  },
  {
    path: '**',
    title: 'Page not found · SevaFund',
    loadComponent: () => import('./pages/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];
