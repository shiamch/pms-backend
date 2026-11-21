import {
    monthRange,
    todayInAppTz,
} from '../../src/modules/expenses/shared/month'

describe('month helpers', () => {
    it('use the app time zone (Asia/Dhaka, UTC+6) for today', () => {
        // 20:00 UTC on 30 Nov is already 02:00 on 1 Dec in Dhaka.
        expect(todayInAppTz(new Date('2026-11-30T20:00:00Z'))).toBe(
            '2026-12-01',
        )
        expect(todayInAppTz(new Date('2026-11-30T17:59:00Z'))).toBe(
            '2026-11-30',
        )
    })

    it('return a [start, end) range, rolling over the year in December', () => {
        expect(monthRange('2026-11')).toEqual({
            start: '2026-11-01',
            end: '2026-12-01',
        })
        expect(monthRange('2026-12')).toEqual({
            start: '2026-12-01',
            end: '2027-01-01',
        })
    })
})
