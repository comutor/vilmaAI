import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClerkProvider, useAuth } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Shell } from '@/components/shell';
import { InterviewSyncProvider } from '@/components/interview-sync';
import Dashboard from '@/pages/dashboard';
import Prepare from '@/pages/prepare';
import Interview from '@/pages/interview';
import Feedback from '@/pages/feedback';
import HistoryPage from '@/pages/history';
import Progress from '@/pages/progress';
import Settings from '@/pages/settings';
import SignInPage from '@/pages/sign-in';
import SignUpPage from '@/pages/sign-up';
import OnboardingPage from '@/pages/onboarding';
import AccountPage from '@/pages/account';
import { Terms, PrivacyPage } from '@/components/legal';
import { CoachGate, IdentityGate, RequireProfile } from '@/components/gates';
import { basePath, stripBase } from '@/lib/base';
import {
  Redirect,
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const directClerk = import.meta.env.VITE_CLERK_AUTH_MODE === 'direct';
const clerkPubKey = directClerk ? import.meta.env.VITE_CLERK_PUBLISHABLE_KEY : publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = directClerk ? undefined : import.meta.env.VITE_CLERK_PROXY_URL;

const queryClient = new QueryClient();

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: 'hsl(152 55% 60%)',
    colorForeground: 'hsl(0 0% 94%)',
    colorMutedForeground: 'hsl(0 0% 65%)',
    colorDanger: 'hsl(0 75% 65%)',
    colorBackground: 'hsl(0 0% 5%)',
    colorInput: 'hsl(0 0% 7%)',
    colorInputForeground: 'hsl(0 0% 94%)',
    colorNeutral: 'hsl(0 0% 50%)',
    fontFamily: "'DM Sans', system-ui, sans-serif",
    borderRadius: '0.875rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[hsl(0_0%_5%)] border border-white/15 rounded-lg w-[440px] max-w-full overflow-hidden',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-white font-extrabold',
    headerSubtitle: 'text-white/60',
    socialButtonsBlockButtonText: 'text-white font-semibold',
    formFieldLabel: 'text-white/80 font-bold',
    footerActionLink: 'text-[hsl(152_55%_60%)] font-bold',
    footerActionText: 'text-white/60',
    dividerText: 'text-white/60',
    identityPreviewEditButton: 'text-[hsl(152_55%_60%)]',
    formFieldSuccessText: 'text-[hsl(152_55%_60%)]',
    alertText: 'text-white',
    logoBox: 'h-10',
    logoImage: 'h-10 w-10 rounded-lg',
    socialButtonsBlockButton: 'border border-white/20 bg-transparent rounded-md',
    formButtonPrimary: 'bg-[hsl(152_55%_60%)] text-black rounded-md font-bold normal-case',
    formFieldInput: 'bg-[hsl(0_0%_7%)] border border-white/20 text-white',
    footerAction: 'bg-transparent',
    dividerLine: 'bg-white/15',
    alert: 'border border-white/15 bg-white/5',
    otpCodeFieldInput: 'border border-white/20 text-white',
    formFieldRow: 'text-white',
    main: 'text-[hsl(0_0%_8%)]',
  },
};

function HomeRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return null;
  if (isSignedIn) return <Redirect to="/dashboard" />;
  return <Redirect to="/sign-in" />;
}

function Router() {
  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <Shell><RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={HomeRoute} />
        <Route path="/dashboard"><RequireProfile><Dashboard /></RequireProfile></Route>
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/onboarding" component={OnboardingPage} />
        <Route path="/account" component={AccountPage} />
        <Route path="/prepare"><CoachGate><Prepare /></CoachGate></Route>
        <Route path="/interview"><CoachGate><Interview /></CoachGate></Route>
        <Route path="/feedback/:id"><CoachGate><Feedback /></CoachGate></Route>
        <Route path="/history"><CoachGate><HistoryPage /></CoachGate></Route>
        <Route path="/progress"><CoachGate><Progress /></CoachGate></Route>
        <Route path="/settings"><CoachGate><Settings /></CoachGate></Route>
        <Route path="/terms" component={Terms} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary></Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: 'Welcome back to Vilma', subtitle: 'Log in to keep rehearsing' } },
        signUp: { start: { title: 'Create your Vilma account', subtitle: 'Practice privately for your first interview' } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <IdentityGate>
            <InterviewSyncProvider><Router /></InterviewSyncProvider>
          </IdentityGate>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
