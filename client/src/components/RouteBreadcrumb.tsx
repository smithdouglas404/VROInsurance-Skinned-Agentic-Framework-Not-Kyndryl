import { Link, useLocation } from 'wouter';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';
import { dashboardEntryPath } from '@/lib/dashboardLanding';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

const routeLabels: Record<string, string> = {
  'dashboard': 'Dashboard',
  'tmo': 'Transformation',
  'finops': 'FinOps',
  'okr': 'OKR Mapping',
  'governance': 'Governance',
  'planning': 'Planning',
  'ocm': 'OCM',
  'pmo': 'PMO',
  'settings': 'Settings',
  'white-label': 'White-Label Wizard',
  'mcp-config': 'MCP Config',
  'vro-framework': 'VRO Framework',
  'ingestion': 'Project Ingestion',
  'command-center': 'Agent Command Center',
  'value-proposition': 'Value Proposition',
  'sustainability': 'Sustainability',
  'risk': 'Risk Center',
  'segment': 'Segment',
  'division': 'Division',
  'project': 'Project',
};

interface ParentRoute {
  label: string;
  href: string;
}

const intermediateRoutes: Record<string, string> = {
  'segment': '/dashboard?tab=portfolios',
  'division': '/dashboard?tab=portfolios',
  'project': '/dashboard?tab=portfolios',
};

const routeParents: Record<string, ParentRoute[]> = {
  '/white-label/switch': [],
  '/white-label': [
    { label: 'Settings', href: '/settings' },
  ],
};

interface RouteBreadcrumbProps {
  activeTab?: string;
  labelOverrides?: Record<string, string>;
}

export function RouteBreadcrumb({ activeTab, labelOverrides }: RouteBreadcrumbProps) {
  const [location] = useLocation();
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();

  if (location === '/' || location === '/home') return null;

  const segments = location.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const crumbs: { label: string; href: string }[] = [{
    label: 'Home',
    href: companyResolved ? dashboardEntryPath(company.id) : '/dashboard',
  }];

  const parentOverride = routeParents[location];
  if (parentOverride) {
    parentOverride.forEach(p => crumbs.push(p));
    const lastSeg = segments[segments.length - 1];
    const label = location === '/white-label/switch' ? 'Switch Company' : routeLabels[lastSeg] || lastSeg.charAt(0).toUpperCase() + lastSeg.slice(1).replace(/-/g, ' ');
    crumbs.push({ label, href: location });
  } else {
    let currentPath = '';
    segments.forEach((seg) => {
      currentPath += `/${seg}`;
      const label = labelOverrides?.[seg] || routeLabels[seg] || seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
      const href = intermediateRoutes[seg] && currentPath !== location ? intermediateRoutes[seg] : currentPath;
      crumbs.push({ label, href });
    });
  }

  if (activeTab && activeTab !== 'overview' && location === '/dashboard') {
    const tabLabels: Record<string, string> = {
      'portfolios': 'Portfolios',
      'segments': 'Business Segments',
      'business-cases': 'Business Cases',
      'kpi-tracking': 'KPIs',
      'agent-command': 'Agent Command',
      'ingestion': 'Project Ingestion',
    };
    crumbs.push({ label: tabLabels[activeTab] || activeTab, href: '#' });
  }

  return (
    <div className="px-4 md:px-8 py-2 bg-gray-50 border-b border-gray-100" data-testid="route-breadcrumb">
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.flatMap((crumb, i) => {
            const isLast = i === crumbs.length - 1;
            const items = [];
            if (i > 0) {
              items.push(<BreadcrumbSeparator key={`sep-${i}`} />);
            }
            items.push(
              <BreadcrumbItem key={crumb.href + i}>
                {isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.href}>{crumb.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            );
            return items;
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
