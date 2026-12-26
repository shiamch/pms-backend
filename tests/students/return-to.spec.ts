import { safeStudentReturnTo } from '../../src/modules/students/oauth/return-to'

describe('safeStudentReturnTo', () => {
    it.each([
        '/',
        '/courses/a/b',
        '/courses?page=2',
        '/courses?next=/admin',
        '/courses/a#part-2',
        '/courses/%E0%A6%86',
        '/courses/আমার-কোর্স',
        '/courses/100%25',
        '/courses/a/../b',
        '/administration',
        '/courses/admin',
    ])('keeps %s', (value) => {
        expect(safeStudentReturnTo(value)).toBe(value)
    })

    it.each([
        ['undefined', undefined],
        ['null', null],
        ['an array', ['/courses/a', '/courses/b']],
        ['an object', { path: '/courses/a' }],
        ['an empty string', ''],
        ['a relative path', 'courses/a'],
        ['another site', 'https://evil.com'],
        ['a script', 'javascript:alert(1)'],
        ['a protocol-relative URL', '//evil.com'],
        ['an encoded second slash', '/%2Fevil.com'],
        ['a backslash', '/\\evil.com'],
        ['a backslash later in the path', '/courses\\a'],
        ['an encoded backslash', '/%5Cevil.com'],
        ['a tab that browsers drop', '/\t/evil.com'],
        ['a line break', '/courses\r\nX-Header: 1'],
        ['an encoded line break', '/courses/%0D%0Aa'],
        ['the admin home', '/admin'],
        ['an admin page', '/admin/blogs'],
        ['admin with a query', '/admin?a=1'],
        ['admin with a fragment', '/admin#a'],
        ['admin in capitals', '/Admin/blogs'],
        ['encoded admin', '/%61dmin'],
        ['admin through dots', '/courses/../admin'],
        ['admin through encoded dots', '/courses/%2e%2e/admin'],
        ['admin through an encoded slash', '/courses/..%2Fadmin'],
        ['admin through double slashes', '/courses/..//admin'],
        ['admin that seems to leave', '/admin/..%2Fcourses'],
        ['an admin page that seems to leave', '/admin/blogs/..%2F..'],
        ['admin with only encoded slashes', '/admin/blogs%2F..%2F..'],
        ['admin that seems to go home', '/admin/blogs/1%2F..%2F..%2F..'],
        ['dots before and after admin', '/a/../Admin/..%2Fcourses'],
        ['a lone percent sign', '/%'],
        ['broken UTF-8', '/courses/%E0%A6'],
        ['a value too long for the cookie', `/courses/${'a'.repeat(2500)}`],
    ])('replaces %s', (_name, value) => {
        expect(safeStudentReturnTo(value)).toBe('/courses')
    })
})
