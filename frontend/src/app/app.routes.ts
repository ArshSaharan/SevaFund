import { Routes } from '@angular/router';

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
    path: 'admin',
    title: 'Moderation · SevaFund',
    loadComponent: () => import('./pages/admin/admin.component').then((m) => m.AdminComponent),
  },
  { path: '**', redirectTo: '' },
];
