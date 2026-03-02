'use client';

import { CheckCircle } from 'lucide-react';

const STEPS = [
  { label: 'Facility Setup', path: '' },
  { label: 'Upload', path: 'upload' },
  { label: 'Calculate', path: 'calculate' },
  { label: 'Readiness', path: 'readiness' },
  { label: 'Report', path: 'report' },
];

export default function ProgressSteps({ currentStep }: { currentStep: number }) {
  return (
    <div className="flex items-center gap-1 mb-8">
      {STEPS.map((step, i) => (
        <div key={step.path} className="flex items-center">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                i < currentStep
                  ? 'bg-green-600 text-white'
                  : i === currentStep
                  ? 'bg-green-600 text-white ring-2 ring-green-300 ring-offset-2'
                  : 'bg-gray-200 text-gray-500'
              }`}
            >
              {i < currentStep ? <CheckCircle className="w-5 h-5" /> : i + 1}
            </div>
            <span
              className={`text-sm hidden sm:inline ${
                i === currentStep ? 'font-semibold text-gray-900' : 'text-gray-500'
              }`}
            >
              {step.label}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <div className={`w-8 h-0.5 mx-2 ${i < currentStep ? 'bg-green-600' : 'bg-gray-200'}`} />
          )}
        </div>
      ))}
    </div>
  );
}
