import { Request, Response } from 'express'
import { matchedData } from 'express-validator'
import { currentMonth } from '../shared/month'
import { ReportService } from './report.service'

export class ReportController {
    constructor(private readonly reportService: ReportService) {}

    /** GET /dashboard?month= - the expense dashboard (current month by default). */
    dashboard = async (req: Request, res: Response) => {
        const { month } = matchedData<{ month?: string }>(req)
        res.json(await this.reportService.dashboard(month ?? currentMonth()))
    }

    /** GET /weekly?month= - spending per Saturday-to-Friday week. */
    weekly = async (req: Request, res: Response) => {
        const { month } = matchedData<{ month?: string }>(req)
        res.json(await this.reportService.weekly(month ?? currentMonth()))
    }
}
