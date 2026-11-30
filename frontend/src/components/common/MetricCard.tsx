import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, Award, BookOpen, CheckCircle2, FileText, Info, Video, ArrowUpRight, type LucideIcon } from 'lucide-react';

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
}) => {
  const IconComponent = metricIcons[iconName] ?? Activity;

  const changeStyles = {
    positive: 'text-violet-800 bg-violet-50 border border-violet-100',
    negative: 'text-rose-600 bg-rose-50',
    neutral: 'text-slate-600 bg-slate-50',
  };

  const cardBody = (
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
