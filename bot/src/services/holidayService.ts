import axios from 'axios';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';

const BRASIL_API_BASE_URL = 'https://brasilapi.com.br/api/feriados/v1';
const DAY_MS = 1000 * 60 * 60 * 24;
const DEFAULT_CACHE_TTL_MS = DAY_MS;
const DEFAULT_CACHE_FILE =
    process.env.HOLIDAY_CACHE_PATH ?? path.join(os.tmpdir(), 'bot-feriados-holidays.json');

export interface Holiday {
    /** Data no formato ISO (YYYY-MM-DD), sem componente de horário. */
    date: string;
    name: string;
}

export type HolidayFetcher = (year: number) => Promise<Holiday[]>;

export interface HolidayServiceOptions {
    fetcher?: HolidayFetcher;
    cacheTtlMs?: number;
    cacheFilePath?: string;
    now?: () => Date;
    logger?: Pick<Console, 'warn' | 'error'>;
}

interface CacheEntry {
    data: Holiday[];
    fetchedAt: number;
}

type DiskCache = Record<string, Holiday[]>;

function isHoliday(value: unknown): value is Holiday {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as Holiday).date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test((value as Holiday).date) &&
        typeof (value as Holiday).name === 'string'
    );
}

function normalizeHolidays(raw: unknown): Holiday[] {
    if (!Array.isArray(raw)) {
        throw new Error('Resposta inválida da BrasilAPI: esperado um array de feriados.');
    }

    return raw
        .filter(isHoliday)
        .map((holiday) => ({ date: holiday.date, name: holiday.name }))
        .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Retorna a data (YYYY-MM-DD) correspondente a `date` no fuso informado.
 * Evita desvios de UTC transformando o instante real no calendário local.
 */
export function toDateInTimeZone(date: Date, timeZone: string = SAO_PAULO_TIMEZONE): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);

    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;

    if (!year || !month || !day) {
        throw new Error(`Não foi possível converter a data para o fuso ${timeZone}.`);
    }

    return `${year}-${month}-${day}`;
}

/** Data de "hoje" no fuso de Brasília. */
export function todayInSaoPaulo(now: Date = new Date()): string {
    return toDateInTimeZone(now, SAO_PAULO_TIMEZONE);
}

function toUtcMs(dateOnly: string): number {
    const [year, month, day] = dateOnly.split('-').map(Number);
    if (!year || !month || !day) {
        throw new Error(`Data inválida: ${dateOnly}`);
    }
    return Date.UTC(year, month - 1, day);
}

/** Diferença em dias inteiros entre duas datas calendário (YYYY-MM-DD). */
export function daysBetween(fromDateOnly: string, toDateOnly: string): number {
    return Math.round((toUtcMs(toDateOnly) - toUtcMs(fromDateOnly)) / DAY_MS);
}

export async function brasilApiFetcher(year: number): Promise<Holiday[]> {
    const response = await axios.get(`${BRASIL_API_BASE_URL}/${year}`, { timeout: 5000 });
    return normalizeHolidays(response.data);
}

export class HolidayService {
    private readonly fetcher: HolidayFetcher;
    private readonly cacheTtlMs: number;
    private readonly cacheFilePath: string;
    private readonly now: () => Date;
    private readonly logger: Pick<Console, 'warn' | 'error'>;

    private readonly memoryCache = new Map<number, CacheEntry>();
    private diskCache: DiskCache | null = null;

    constructor(options: HolidayServiceOptions = {}) {
        this.fetcher = options.fetcher ?? brasilApiFetcher;
        this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
        this.cacheFilePath = options.cacheFilePath ?? DEFAULT_CACHE_FILE;
        this.now = options.now ?? (() => new Date());
        this.logger = options.logger ?? console;
    }

    getToday(): string {
        return todayInSaoPaulo(this.now());
    }

    async getHolidays(year: number): Promise<Holiday[]> {
        const nowMs = this.now().getTime();
        const cached = this.memoryCache.get(year);

        if (cached && nowMs - cached.fetchedAt < this.cacheTtlMs) {
            return cached.data;
        }

        try {
            const data = await this.fetcher(year);
            this.memoryCache.set(year, { data, fetchedAt: nowMs });
            this.writeDiskCache(year, data);
            return data;
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            this.logger.warn(`[holidays] Falha ao buscar feriados de ${year}: ${reason}`);

            const diskFallback = this.readDiskCache(year);
            if (diskFallback) {
                this.memoryCache.set(year, { data: diskFallback, fetchedAt: nowMs });
                return diskFallback;
            }

            if (cached) {
                return cached.data;
            }

            throw error;
        }
    }

    async getMonthHolidays(year: number, month: number): Promise<Holiday[]> {
        const holidays = await this.getHolidays(year);
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        return holidays.filter((holiday) => holiday.date.startsWith(prefix));
    }

    async getCurrentMonthHolidays(): Promise<Holiday[]> {
        const today = this.getToday();
        const year = Number(today.slice(0, 4));
        const month = Number(today.slice(5, 7));
        return this.getMonthHolidays(year, month);
    }

    /**
     * Retorna o próximo feriado a partir de `fromDate` (padrão: hoje em Brasília).
     * Consulta o ano atual e, na virada de ano, também o ano seguinte.
     */
    async getUpcoming(
        fromDate: string = this.getToday(),
    ): Promise<{ holiday: Holiday; daysUntil: number } | null> {
        const startYear = Number(fromDate.slice(0, 4));
        const years = [startYear, startYear + 1];
        const collected: Holiday[] = [];

        for (const year of years) {
            try {
                collected.push(...(await this.getHolidays(year)));
            } catch {
                // Se um dos anos falhar, seguimos com o que já foi coletado.
            }
        }

        const upcoming = collected
            .filter((holiday) => holiday.date >= fromDate)
            .sort((a, b) => a.date.localeCompare(b.date))[0];

        if (!upcoming) {
            return null;
        }

        return { holiday: upcoming, daysUntil: daysBetween(fromDate, upcoming.date) };
    }

    private loadDiskCache(): DiskCache {
        if (this.diskCache) {
            return this.diskCache;
        }

        try {
            const raw = fs.readFileSync(this.cacheFilePath, 'utf8');
            const parsed: unknown = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                this.diskCache = parsed as DiskCache;
            }
        } catch {
            // Cache em disco ausente ou corrompido: ignorado de forma segura.
        }

        this.diskCache ??= {};
        return this.diskCache;
    }

    private writeDiskCache(year: number, data: Holiday[]): void {
        try {
            const cache = this.loadDiskCache();
            cache[String(year)] = data;
            fs.mkdirSync(path.dirname(this.cacheFilePath), { recursive: true });
            fs.writeFileSync(this.cacheFilePath, JSON.stringify(cache), 'utf8');
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            this.logger.warn(`[holidays] Não foi possível gravar o cache em disco: ${reason}`);
        }
    }

    private readDiskCache(year: number): Holiday[] | null {
        const entry = this.loadDiskCache()[String(year)];
        return Array.isArray(entry) && entry.every(isHoliday) ? entry : null;
    }
}

export const holidayService = new HolidayService();
