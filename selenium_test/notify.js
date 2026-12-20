
const { Builder, By, until } = require('selenium-webdriver');
const assert = require('assert');

async function runHodEventTests() {
    const driver = await new Builder()
        .forBrowser('chrome')
        .build();

    const pause = async () => driver.sleep(2000);

    const hodEmail = 'vijayalakshmi.m@kletech.ac.in';
    const hodPassword = 'Abcd@12345';

    try {
        // TEST 1: Open application
        await driver.get('http://localhost:5173');
        await driver.manage().window().maximize();
        await pause();

        // TEST 2: HOD Login
        await driver.wait(
            until.elementLocated(By.id('login-id')), 10000
        );

        await driver.findElement(By.id('login-id'))
            .sendKeys(hodEmail);

        await driver.findElement(By.id('login-pw'))
            .sendKeys(hodPassword);

        await pause();

        // Manually enter CAPTCHA
        console.log('Enter the 5-character CAPTCHA in Chrome.');

        await driver.wait(async () => {
            try {
                const captcha = await driver.findElement(By.id('login-cap'));
                const value = await captcha.getAttribute('value');
                return value && value.length === 5;
            } catch (e) {
                return false;
            }
        }, 120000);

        await pause();

        // Click Login
        const buttons = await driver.findElements(By.css('button'));
        let loginButton;

        for (const button of buttons) {
            if (await button.isDisplayed()) {
                const text = await button.getText();

                if (/login|log in|sign in/i.test(text)) {
                    loginButton = button;
                    break;
                }
            }
        }

        assert(loginButton, 'Login button not found');

        await loginButton.click();

        // Verify successful login
        await driver.wait(async () => {
            const fields = await driver.findElements(By.id('login-id'));
            return fields.length === 0;
        }, 30000);

        console.log('PASS: HOD login successful');
        await pause();

        // TEST 3: Navigate to University Events
        const eventsNav = await driver.wait(
            until.elementLocated(
                By.xpath(
                    "//*[self::button or self::a]" +
                    "[normalize-space()='University Events']"
                )
            ),
            10000
        );

        await driver.wait(
            until.elementIsVisible(eventsNav), 5000
        );

        await eventsNav.click();
        await pause();

        console.log('PASS: University Events opened');

        // Wait for event creation form
        await driver.wait(
            until.elementLocated(
                By.xpath(
                    "//h3[normalize-space()='Post an Event / Announcement']"
                )
            ),
            10000
        );

        const form = await driver.findElement(
            By.xpath(
                "//section[contains(@class,'card')]" +
                "[.//h3[normalize-space()='Post an Event / Announcement']]" +
                "//form"
            )
        );

        const inputs = await form.findElements(
            By.css('input.f:not([type="file"])')
        );

        assert.strictEqual(
            inputs.length, 2,
            'Event title/details fields not found'
        );

        const titleInput = inputs[0];
        const detailsInput = inputs[1];

        const categorySelect = await form.findElement(
            By.css('select.f')
        );

        const publishButton = await form.findElement(
            By.css('button[type="submit"]')
        );

        // TEST 4: NEGATIVE TEST - Empty event title
        const initialRows = await driver.findElements(
            By.css('.tbl tbody tr')
        );

        const initialCount = initialRows.length;

        await titleInput.clear();

        await detailsInput.clear();
        await detailsInput.sendKeys(
            'Hackathon at KLE Technological University'
        );

        await publishButton.click();
        await pause();

        const errorMessage = await driver.wait(async () => {
            const errors = await driver.findElements(
                By.css('.toast, .inline-err, [role="alert"]')
            );

            for (const error of errors) {
                if (await error.isDisplayed()) {
                    return await error.getText();
                }
            }

            return false;
        }, 5000).catch(() => '');

        const rowsAfterNegative = await driver.findElements(
            By.css('.tbl tbody tr')
        );

        assert.strictEqual(
            rowsAfterNegative.length,
            initialCount,
            'Empty-title event was unexpectedly published'
        );

        console.log('PASS: Empty event title rejected');
        if (errorMessage) {
            console.log('Validation message:', errorMessage);
        }

        await pause();

        // TEST 5: POSITIVE TEST - Publish hackathon
        const hackathonTitle =
            'National Hackathon ' + Date.now();

        await titleInput.clear();
        await titleInput.sendKeys(hackathonTitle);

        // Select first available category
        const options = await categorySelect.findElements(
            By.css('option')
        );

        if (options.length > 0) {
            await categorySelect.sendKeys(
                await options[0].getText()
            );
        }

        await detailsInput.clear();

        await detailsInput.sendKeys(
            'Date: 25 January 2027 | ' +
            'Venue: KLE Technological University | ' +
            'Register for the National Hackathon.'
        );

        await pause();

        await publishButton.click();

        console.log('Publishing hackathon announcement...');

        // TEST 6: Verify event appears in table
        await driver.wait(async () => {
            const rows = await driver.findElements(
                By.css('.tbl tbody tr')
            );

            for (const row of rows) {
                const text = await row.getText();

                if (text.includes(hackathonTitle)) {
                    return true;
                }
            }

            return false;
        }, 15000);

        await pause();

        let eventFound = false;

        const finalRows = await driver.findElements(
            By.css('.tbl tbody tr')
        );

        for (const row of finalRows) {
            const text = await row.getText();

            if (text.includes(hackathonTitle)) {
                eventFound = true;
                console.log('Verified announcement:', text);
                break;
            }
        }

        assert(eventFound, 'Hackathon event not found');

        console.log('\n================================');
        console.log('ALL SELENIUM TESTS COMPLETED');
        console.log('================================');
        console.log('HOD Login: PASS');
        console.log('University Events Navigation: PASS');
        console.log('Empty Title Validation: PASS');
        console.log('Hackathon Publishing: PASS');
        console.log('Event Verification: PASS');
        console.log('================================');

    } catch (error) {
        console.error('TEST FAILED:', error);
    } finally {
        await pause();
        await driver.quit();
    }
}

runHodEventTests();
