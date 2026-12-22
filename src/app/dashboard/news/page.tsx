'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  User,
  ShieldCheck,
  Heart,
  Scale,
  TrendingUp,
  AlertTriangle,
  Newspaper,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { apiClient, type HealthNewsResponse } from '@/lib/api-client';

const recommendedVaccines = [
  { name: 'Influenza (Flu)', details: 'Recommended annually for all ages.' },
  {
    name: 'Tetanus, Diphtheria, Pertussis (Tdap)',
    details: 'Booster recommended every 10 years.',
  },
  {
    name: 'COVID-19',
    details: 'Stay up-to-date with the latest booster recommendations.',
  },
];

export default function HealthAlertsPage() {
  const [biodata, setBiodata] = useState<{
    age: number | null;
    gender: string;
    height: string;
    weight: string;
  }>({
    age: null,
    gender: 'N/A',
    height: 'N/A',
    weight: 'N/A',
  });
  const [news, setNews] = useState<HealthNewsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const storedProfile = localStorage.getItem('userProfile');
      const storedBiodata = localStorage.getItem('userBiodata');

      let age: number | null = null;
      let gender = 'N/A';
      if (storedProfile) {
        const profile = JSON.parse(storedProfile);
        gender = profile.gender || 'N/A';
        if (profile.dob) {
          const birthDate = new Date(profile.dob);
          age = new Date().getFullYear() - birthDate.getFullYear();
        }
      }

      let height = 'N/A';
      let weight = 'N/A';
      if (storedBiodata) {
        const data = JSON.parse(storedBiodata);
        height = data.height ? `${data.height} cm` : 'N/A';
        weight = data.weight ? `${data.weight} kg` : 'N/A';
      }

      setBiodata({ age, gender, height, weight });
    } catch (error) {
      console.error('Failed to load user data from localStorage', error);
    }
  }, []);

  const loadNews = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getNews();
      setNews(data);
    } catch (error) {
      console.error('Failed to fetch health news', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary">Health Alerts</h1>
          <p className="mt-2 text-muted-foreground">
            Stay informed with personalized health alerts and live medical news.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadNews()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh News
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User /> Your Health Snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Heart className="h-4 w-4" /> Age
              </div>
              <div className="font-semibold">{biodata.age ?? 'N/A'}</div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <TrendingUp className="h-4 w-4" /> Gender
              </div>
              <div className="font-semibold">{biodata.gender}</div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <TrendingUp className="h-4 w-4" /> Height
              </div>
              <div className="font-semibold">{biodata.height}</div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Scale className="h-4 w-4" /> Weight
              </div>
              <div className="font-semibold">{biodata.weight}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck /> Recommended Vaccines
            </CardTitle>
            <CardDescription>
              Based on general guidelines. Consult your doctor for personalized advice.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {recommendedVaccines.map((vaccine, index) => (
                <li key={index} className="flex items-start gap-3">
                  <div className="p-1.5 bg-primary/10 rounded-full mt-1">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="font-semibold">{vaccine.name}</p>
                    <p className="text-sm text-muted-foreground">{vaccine.details}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Newspaper /> Health News &amp; Alerts
          </CardTitle>
          <CardDescription>
            Latest health announcements and clinical updates from WebMD, ScienceDaily, and curated
            briefings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(news?.items ?? []).map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-4 p-4 border rounded-lg bg-secondary/50"
            >
              <div className="p-2 bg-primary/10 rounded-full shrink-0">
                <AlertTriangle className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{item.title}</h3>
                  <Badge variant="secondary">{item.source}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {new Date(item.published_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · {item.category}
                </p>
                <p className="text-sm">{item.summary}</p>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline pt-1"
                >
                  Read Source <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
