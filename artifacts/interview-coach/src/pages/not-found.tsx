import { Link } from 'wouter';
import { Page, Header } from '@/components/bits';

export default function NotFound() {
  return <Page><Header eyebrow="404" title="This page is not in the notebook" />
    <Link href="/" className="btn btn-primary" data-testid="link-home">Back to practice</Link></Page>;
}
