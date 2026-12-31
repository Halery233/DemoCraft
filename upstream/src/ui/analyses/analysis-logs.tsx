import React, { type ReactNode } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import type { Analysis } from 'csdm/common/types/analysis';
import { AnalysisStatus } from 'csdm/common/types/analysis-status';
import { useSelectedAnalysis } from './use-selected-analysis-demo-id';
import { assertNever } from 'csdm/common/assert-never';
import { isAnalysisErrorStatus } from './analysis-status';
import { CopyButton } from 'csdm/ui/components/buttons/copy-button';
import { ExternalLink } from 'csdm/ui/components/external-link';
import { ExclamationTriangleIcon } from 'csdm/ui/icons/exclamation-triangle-icon';
import { isErrorCode } from 'csdm/common/is-error-code';
import { ErrorCode } from 'csdm/common/error-code';

function useGenerateLogs() {
  const { t } = useLingui();

  return (analysis: Analysis) => {
    const logs: string[] = [
      t({
        context: 'Analysis status',
        message: 'Pending analysis…',
      }),
    ];
    const analyzingMessage = t({
      context: 'Analysis status',
      message: 'Analyzing demo…',
    });
    const analyzeErrorMessage = t({
      context: 'Analysis status',
      message: 'An error occurred while analyzing the demo.',
    });
    const analyzeSuccessMessage = t({
      context: 'Analysis status',
      message: 'Analysis succeed.',
    });
    const insertingMessage = t({
      context: 'Analysis status',
      message: 'Inserting match…',
    });

    switch (analysis.status) {
      case AnalysisStatus.Pending:
        return logs;
      case AnalysisStatus.Analyzing:
        logs.push(analyzingMessage);
        break;
      case AnalysisStatus.AnalyzeError:
        logs.push(analyzingMessage, analyzeErrorMessage);
        break;
      case AnalysisStatus.AnalyzeSuccess:
        logs.push(analyzingMessage, analyzeSuccessMessage);
        break;
      case AnalysisStatus.Inserting:
        logs.push(analyzingMessage, analyzeSuccessMessage, insertingMessage);
        break;
      case AnalysisStatus.InsertSuccess:
        logs.push(
          analyzingMessage,
          analyzeSuccessMessage,
          insertingMessage,

          t({
            context: 'Analysis status',
            message: 'Match inserted into the database.',
          }),
        );
        break;
      case AnalysisStatus.InsertError:
        logs.push(
          analyzingMessage,
          analyzeSuccessMessage,
          insertingMessage,

          t({
            context: 'Analysis status',
            message: 'An error occurred while inserting the match into the database.',
          }),
        );
        break;
      default:
        assertNever(analysis.status, `Unsupported analysis status: ${analysis.status as string}`);
    }

    return logs;
  };
}

export function AnalysisLogs() {
  const selectedAnalysis = useSelectedAnalysis();
  const generateLogs = useGenerateLogs();

  if (selectedAnalysis === undefined) {
    return null;
  }

  const logs = generateLogs(selectedAnalysis);

  const renderError = () => {
    let message: ReactNode;

    if (isErrorCode(selectedAnalysis.errorCode)) {
      const errorCodeMapping = {
        [ErrorCode.InsertMatchDuplicatedChecksum]: 'INSERT_MATCH_DUPLICATED_CHECKSUM',
        [ErrorCode.InsertRoundsError]: 'INSERT_ROUNDS_ERROR',
      } as Record<ErrorCode, string>;

      const errorCode = errorCodeMapping[selectedAnalysis.errorCode] ?? 'UNKNOWN';
      message = (
        <div>
          <p>
            <Trans>
              The analysis failed with the error code: <strong className="selectable">{errorCode}</strong>
            </Trans>
          </p>
          <p>
            <Trans>
              Please read the error codes{' '}
              <ExternalLink href="https://cs-demo-manager.com/docs/guides/demos-analysis#analysis-errors">
                documentation
              </ExternalLink>{' '}
              to understand the code signification and what you can do.
            </Trans>
          </p>
          <p>
            <Trans>
              Please read and follow the instructions on{' '}
              <ExternalLink href="https://github.com/akiver/cs-demo-manager/issues/new?assignees=&labels=&projects=&template=bug_report.yml">
                GitHub
              </ExternalLink>{' '}
              to report the issue <strong>only if the documentation says you should for this error code</strong>.
            </Trans>
          </p>
        </div>
      );
    } else {
      message = (
        <p>
          <Trans>
            Please read and follow the instructions on{' '}
            <ExternalLink href="https://github.com/akiver/cs-demo-manager/issues/new?assignees=&labels=&projects=&template=bug_report.yml">
              GitHub
            </ExternalLink>{' '}
            to report the issue.
          </Trans>
        </p>
      );
    }

    return (
      <div className="flex items-center gap-x-8 py-8">
        <ExclamationTriangleIcon className="size-24 text-red-700" />
        {message}
      </div>
    );
  };

  return (
    <div className="mx-16 mt-auto mb-16 h-[380px] overflow-y-auto rounded-18 border border-gray-300/45 bg-gray-75 p-16">
      <div className="flex flex-col justify-end gap-4 text-caption text-gray-800">
        {logs.map((log, index) => {
          return <p key={`${log}${index}`}>{log}</p>;
        })}
        {isAnalysisErrorStatus(selectedAnalysis.status) && renderError()}
      </div>
      {selectedAnalysis.output && (
        <div className="mt-12 flex w-full flex-col gap-y-8">
          <div className="flex items-center gap-x-8">
            <p className="text-body-strong text-gray-900">
              <Trans>Logs:</Trans>
            </p>
            <CopyButton data={selectedAnalysis.output} />
          </div>
          <div className="max-h-[600px] overflow-auto rounded-12 border border-gray-300/40 bg-gray-50">
            <pre className="p-12 text-caption text-gray-800 select-text">{selectedAnalysis.output}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
