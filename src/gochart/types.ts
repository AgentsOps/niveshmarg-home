/**
 * The page config the GoCharting page and its panels read (built by the /go/chart page from the
 * instrument registry). Edge's paper ticket, permissions and backtest runs are not part of this
 * app: the strategy runner, paper trading, backtests and the AI features were left out.
 */
import type { PageConfig } from './datafeed';
import type { StudyDefaults } from './features/studyChoices';

export interface SuiteConfig extends PageConfig {
    /** Feature switches by key; anything not listed counts as on. */
    features?: Record<string, boolean>;
    studyDefaults?: StudyDefaults;
}
