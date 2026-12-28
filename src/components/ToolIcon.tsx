import * as Icons from 'lucide-react';
import type { LucideProps } from 'lucide-react';

interface ToolIconProps extends LucideProps {
  name: string;
}

const FALLBACK_MAP: Record<string, string> = {
  FileNewspaper: 'Newspaper',
  Instagram: 'Camera',
  Github: 'Code2',
};

export function ToolIcon({ name, className = 'w-5 h-5', ...props }: ToolIconProps) {
  const resolved = FALLBACK_MAP[name] || name;
  const IconComp = (Icons as unknown as Record<string, React.ComponentType<LucideProps>>)[resolved] || Icons.Wrench;
  return <IconComp className={className} {...props} />;
}
