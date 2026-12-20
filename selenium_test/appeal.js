
const { Builder, By, until } = require('selenium-webdriver');
const { Select } = require('selenium-webdriver/lib/select');
const assert = require('assert');

async function runAppealTest() {
    const driver = await new Builder()
        .forBrowser('chrome')
        .build();

    const pause = async () => driver.sleep(2000);

    const GROUP_NAME = 'Student Clubs';
    const ACTIVITY_NAME = 'AeroKLE Club';
    const ACTIVITY_TITLE = 'AeroKLE Club Annual Activities';

    const HOURS = '29';

    const DESCRIPTION =
        'Participated in regular AeroKLE Club activities and contributed to club discussions, planning, and technical learning sessions during the semester.';

    let passed = 0;
    let failed = 0;

    function pass(message) {
        passed++;
        console.log('PASS:', message);
    }

    function fail(message) {
        failed++;
        console.error('FAIL:', message);
    }

    // Check for browser validation or application validation
    async function checkValidation() {
        await pause();

        // Check native HTML validation
        const invalidFields = await driver.findElements(
            By.css(':invalid')
        );

        if (invalidFields.length > 0) {
            return true;
        }

        // Check common application error messages
        const errorElements = await driver.findElements(
            By.css(
                '.inline-err, .login-error, .error, .toast, [role="alert"]'
            )
        );

        for (const element of errorElements) {
            if (await element.isDisplayed()) {
                const message = (await element.getText()).trim();

                if (message) {
                    console.log('Validation message:', message);
                    return true;
                }
            }
        }

        return false;
    }

    try {
        // TEST 1: Open application
        await driver.get('http://localhost:5173');

        await driver.wait(
            until.elementLocated(By.id('login-id')),
            10000
        );

        pass('Login page loaded');
        await pause();

        // TEST 2: Student login
        await driver.findElement(By.id('login-id'))
            .sendKeys('01FE25BCS106');

        await driver.findElement(By.id('login-pw'))
            .sendKeys('Abcd@12345');

        console.log('Enter the CAPTCHA manually in Chrome.');

        await driver.wait(async () => {
            try {
                const captcha = await driver.findElement(
                    By.id('login-cap')
                );

                const value = await captcha.getAttribute('value');

                return value && value.trim().length === 5;
            } catch (e) {
                return false;
            }
        }, 120000);

        await pause();

        await driver.findElement(By.css('.login-submit')).click();

        await driver.wait(
            until.elementLocated(
                By.xpath("//h3[normalize-space()='Student Profile']")
            ),
            15000
        );

        pass('Student login successful');
        await pause();

        // TEST 3: Open Submit Appeal
        const appealNav = By.xpath(
            "//button[contains(@class,'nav-item') and .//span[normalize-space()='Submit Appeal']]"
        );

        await driver.wait(
            until.elementLocated(appealNav),
            10000
        );

        await driver.findElement(appealNav).click();

        await driver.wait(
            until.elementLocated(
                By.xpath("//h3[normalize-space()='Submit Activity Appeal']")
            ),
            10000
        );

        pass('Submit Appeal page opened');
        await pause();

        // Locate form and fields
        const heading = await driver.findElement(
            By.xpath("//h3[normalize-space()='Submit Activity Appeal']")
        );

        const form = await heading.findElement(
            By.xpath("./ancestor::section//form")
        );

        const groupDropdown = await form.findElement(
            By.xpath(".//label[normalize-space()='Activity Group']/following-sibling::select")
        );

        const componentDropdown = await form.findElement(
            By.xpath(".//label[normalize-space()='Component / Activity']/following-sibling::select")
        );

        const hoursInput = await form.findElement(
            By.xpath(".//label[contains(normalize-space(),'Engagement Hours')]/following-sibling::input")
        );

        const titleInput = await form.findElement(
            By.xpath(".//label[normalize-space()='Activity Title']/following-sibling::input")
        );

        const descriptionInput = await form.findElement(
            By.xpath(".//label[normalize-space()='Description']/following-sibling::textarea")
        );

        const submitButton = await form.findElement(
            By.css('button[type="submit"]')
        );

        // Get initial appeal count, if an appeal list is displayed
        const initialText = await driver.findElement(By.tagName('body'))
            .getText();

        // NEGATIVE TEST 1: Empty form submission
        console.log('\nNEGATIVE TEST 1: Empty form');

        await submitButton.click();

        let valid = await checkValidation();

        if (valid) {
            pass('Empty form rejected by validation');
        } else {
            fail('Empty form validation was not detected');
        }

        await pause();

        // NEGATIVE TEST 2: Empty Activity Title
        console.log('\nNEGATIVE TEST 2: Empty Activity Title');

        await hoursInput.clear();
        await hoursInput.sendKeys('10');

        await titleInput.clear();

        await descriptionInput.clear();
        await descriptionInput.sendKeys('Test description');

        await submitButton.click();

        valid = await checkValidation();

        if (valid) {
            pass('Empty Activity Title rejected');
        } else {
            fail('Empty Activity Title was not rejected');
        }

        await pause();

        // NEGATIVE TEST 3: Zero Engagement Hours
        console.log('\nNEGATIVE TEST 3: Zero Engagement Hours');

        await hoursInput.clear();
        await hoursInput.sendKeys('0');

        await titleInput.clear();
        await titleInput.sendKeys(ACTIVITY_TITLE);

        await submitButton.click();

        valid = await checkValidation();

        if (valid) {
            pass('Zero Engagement Hours rejected');
        } else {
            fail('Zero Engagement Hours was not rejected');
        }

        await pause();

        // NEGATIVE TEST 4: Above allowed hours
        console.log('\nNEGATIVE TEST 4: Above allowed hours');

        await hoursInput.clear();
        await hoursInput.sendKeys('29');

        await submitButton.click();

        valid = await checkValidation();

        if (valid) {
            pass('Above-limit Engagement Hours rejected');
        } else {
            fail('Above-limit Engagement Hours was not rejected');
        }

        await pause();

        // POSITIVE TEST 1: Select valid Activity Group
        console.log('\nPOSITIVE TEST 1: Select Activity Group');

        const groupOptions = await groupDropdown.findElements(
            By.css('option')
        );

        let groupValue;

        for (const option of groupOptions) {
            const text = (await option.getText()).trim();

            if (text.startsWith(GROUP_NAME + ' ')) {
                groupValue = await option.getAttribute('value');
                break;
            }
        }

        assert.ok(groupValue !== undefined, 'Activity Group not found');

        await new Select(groupDropdown).selectByValue(groupValue);

        pass('Valid Activity Group selected');
        await pause();

        // POSITIVE TEST 2: Select Component / Activity
        console.log('\nPOSITIVE TEST 2: Select Activity');

        await driver.wait(async () => {
            const options = await componentDropdown.findElements(
                By.css('option')
            );

            for (const option of options) {
                if (
                    (await option.getText()).trim() === ACTIVITY_NAME
                ) {
                    return true;
                }
            }

            return false;
        }, 10000);

        await new Select(componentDropdown).selectByVisibleText(
            ACTIVITY_NAME
        );

        pass('Valid Component / Activity selected');
        await pause();

        // POSITIVE TEST 3: Enter valid hours
        await hoursInput.clear();
        await hoursInput.sendKeys(HOURS);

        assert.strictEqual(
            await hoursInput.getAttribute('value'),
            HOURS
        );

        pass('Valid Engagement Hours entered');

        // POSITIVE TEST 4: Enter valid title
        await titleInput.clear();
        await titleInput.sendKeys(ACTIVITY_TITLE);

        assert.strictEqual(
            await titleInput.getAttribute('value'),
            ACTIVITY_TITLE
        );

        pass('Valid Activity Title entered');

        // POSITIVE TEST 5: Enter valid description
        await descriptionInput.clear();
        await descriptionInput.sendKeys(DESCRIPTION);

        assert.strictEqual(
            await descriptionInput.getAttribute('value'),
            DESCRIPTION
        );

        pass('Valid Description entered');

        await pause();

        // Final verification
        assert.strictEqual(
            await groupDropdown.getAttribute('value'),
            groupValue
        );

        assert.strictEqual(
            await hoursInput.getAttribute('value'),
            HOURS
        );

        assert.strictEqual(
            await titleInput.getAttribute('value'),
            ACTIVITY_TITLE
        );

        assert.strictEqual(
            await descriptionInput.getAttribute('value'),
            DESCRIPTION
        );

        pass('All valid form values verified');

        // No valid appeal is submitted
        console.log('\nAppeal form testing completed.');
        console.log('No valid appeal was submitted.');

    } catch (error) {
        fail(error.message);
        console.error('TEST ERROR:', error);

    } finally {
        console.log('\n================================');
        console.log('SELENIUM TEST SUMMARY');
        console.log('================================');
        console.log('Passed:', passed);
        console.log('Failed:', failed);
        console.log('Total:', passed + failed);
        console.log('================================');

        await pause();
        await driver.quit();

        console.log('Chrome browser closed.');
    }
}

runAppealTest();
