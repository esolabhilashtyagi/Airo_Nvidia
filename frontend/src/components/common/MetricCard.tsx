import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, Award, BookOpen, CheckCircle2, FileText, Info, Video, ArrowUpRight, ExternalLink, type LucideIcon } from 'lucide-react';

const metricIcons: Record<string, LucideIcon> = {
  Activity,
  Award,
  BookOpen,
  CheckCircle2,
  FileText,
  Video,
};

export interface MetricCardProps {
  title: string;
  value: string | number;
  changeText?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  iconName?: string;
  infoText?: string;
  href?: string;
  onClick?: () => void;
  variant?: 'default' | 'compact';
  accent?: boolean;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  changeText,
  changeType = 'neutral',
  iconName = 'Activity',
  infoText,
  href,
  onClick,
  variant = 'default',
  accent = false,
}) => {
  const IconComponent = metricIcons[iconName] ?? Activity;

  const changeStyles = {
    positive: 'text-violet-800 bg-violet-50 border border-violet-100',
    negative: 'text-rose-600 bg-rose-50',
    neutral: 'text-slate-600 bg-slate-50',
  };

  const cardBody = variant === 'compact' ? (
    <div
      title={infoText}
      className={`relative flex h-full items-center gap-4 rounded-2xl border border-slate-100 bg-white px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-all duration-200 ${
        href || onClick ? 'cursor-pointer hover:border-purple-200 hover:shadow-md group' : ''
      }`}
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
          accent
            ? 'bg-[#F3E8FF] text-[#8A36A7]'
            : 'bg-[#F4F5F8] text-slate-500 group-hover:bg-[#F3E8FF] group-hover:text-[#8A36A7]'
        }`}
      >
        <IconComponent className="h-5 w-5" />
      </div>
      <div className="min-w-0 pr-6">
        <div className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-tight">{value}</div>
        <div className="mt-0.5 text-xs sm:text-sm font-medium text-slate-500 truncate">{title}</div>
      </div>
      {href && (
        <ExternalLink className="absolute right-4 top-4 h-4 w-4 text-[#8A36A7] opacity-85 transition-opacity group-hover:opacity-100" />
      )}
    </div>
  ) : (
    <div className={`bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs transition-all duration-200 h-full flex flex-col justify-between ${
      href || onClick ? 'cursor-pointer hover:border-violet-300 hover:shadow-md hover:-translate-y-0.5 group' : ''
    }`}>
      <div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-violet-700 transition-colors">
            {title}
            {infoText && (
              <span title={infoText} aria-label={infoText} className="inline-flex text-slate-400 hover:text-violet-700">
                <Info className="h-3.5 w-3.5" />
              </span>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
              iconName === 'FileText'
                ? 'bg-slate-100 text-slate-700 group-hover:bg-violet-50 group-hover:text-violet-700'
                : 'bg-violet-50 text-violet-700 group-hover:bg-violet-100 group-hover:text-violet-800'
            }`}>
              <IconComponent className="w-5 h-5" />
            </div>
            {href && (
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-violet-700 transition-colors" />
            )}
          </div>
        </div>
        <div className="mt-2.5">
          <div className="text-2xl font-bold tracking-tight text-slate-900 group-hover:text-violet-900 transition-colors">{value}</div>
          {changeText && (
            <div className="mt-2 flex items-center">
              <span
                className={`text-xs font-medium px-2.5 py-0.5 rounded-md ${changeStyles[changeType]}`}
              >
                {changeText}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link to={href} className="block h-full focus:outline-none">
        {cardBody}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="block text-left w-full h-full focus:outline-none">
        {cardBody}
      </button>
    );
  }

  return cardBody;
};
