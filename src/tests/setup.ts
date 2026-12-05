import '@testing-library/jest-dom'
import { configure } from '@testing-library/react'

// A slow machine can take longer than the default second to render the long pages.
configure({ asyncUtilTimeout: 10000 })
