import { DataSource, EntityManager } from 'typeorm'
import { isUniqueViolation } from '../../common/dbErrors'
import { OAuthError, OAuthProfile } from './oauth/oauth-provider'
import { StudentIdentity } from './student-identity.entity'
import { Student } from './student.entity'

const NAME_MAX_LENGTH = 200
const AVATAR_URL_MAX_LENGTH = 2048

/** A name that fits its column. Cut by code point, as Postgres counts, so no emoji is split. */
export const cleanName = (name: string, email: string) => {
    const text = name.trim() || email.split('@')[0]!
    return [...text].slice(0, NAME_MAX_LENGTH).join('')
}

/** Keeps only `https` URLs, since the site shows them as images. */
const cleanAvatarUrl = (url: string | null) => {
    if (!url || url.length > AVATAR_URL_MAX_LENGTH) return null
    return URL.canParse(url) && new URL(url).protocol === 'https:' ? url : null
}

/** Student accounts and the provider identities that belong to them. */
export class StudentService {
    constructor(private readonly dataSource: DataSource) {}

    /**
     * Finds, links or creates the student of a provider account, and refreshes
     * avatar and name, unless the student typed a name at signup. Refuses an email the provider has not verified, because
     * an account is linked to an existing student by email.
     */
    signIn = async (
        provider: string,
        profile: OAuthProfile,
    ): Promise<Student> => {
        if (!profile.emailVerified) {
            throw new OAuthError('Email is not verified')
        }
        const save = () =>
            this.dataSource.transaction((manager) =>
                this.saveStudent(manager, provider, profile),
            )
        try {
            return await save()
        } catch (err) {
            if (!isUniqueViolation(err)) throw err
            // Another first sign-in won the race; now its rows are found.
            return save()
        }
    }

    private saveStudent = async (
        manager: EntityManager,
        provider: string,
        { providerUserId, ...profile }: OAuthProfile,
    ): Promise<Student> => {
        const students = manager.getRepository(Student)
        const identities = manager.getRepository(StudentIdentity)
        const email = profile.email.toLowerCase()
        const detailsFor = (student: Student | null) => ({
            name: student?.firstName
                ? student.name
                : cleanName(profile.name, email),
            avatarUrl: cleanAvatarUrl(profile.avatarUrl),
        })

        const identity = await identities.findOne({
            where: { provider, providerUserId },
            relations: { student: true },
        })
        if (identity?.student) {
            return students.save({
                ...identity.student,
                ...detailsFor(identity.student),
            })
        }

        const existing = await students.findOneBy({ email })
        const student = await students.save({
            ...(existing ?? { email }),
            ...detailsFor(existing),
        })
        await identities.insert({
            studentId: student.id,
            provider,
            providerUserId,
        })
        return student
    }
}
